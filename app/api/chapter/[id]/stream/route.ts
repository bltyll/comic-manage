import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const chapterId = params.id;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (data: object) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
        );
      };

      // 发送初始状态
      sendEvent({ type: 'connected', chapterId });

      // 轮询数据库获取最新状态
      let lastProcessed = -1;
      let lastStatus = '';

      const pollInterval = setInterval(async () => {
        try {
          const chapter = await db.chapter.findUnique({
            where: { id: chapterId },
            include: {
              panels: {
                orderBy: { pageNum: 'desc' },
                take: 1,
              },
              manga: true,
            },
          });

          if (!chapter) {
            sendEvent({ type: 'error', error: '章节不存在' });
            clearInterval(pollInterval);
            controller.close();
            return;
          }

          // 如果有新的 panel，发送 page_done 事件
          if (chapter.processed > lastProcessed) {
            const latestPanel = chapter.panels[0];
            if (latestPanel) {
              let parsedData: any = {};
              try {
                if (latestPanel.llmOutput && latestPanel.llmOutput.trim()) {
                  const llmOutput = JSON.parse(latestPanel.llmOutput);
                  parsedData = llmOutput.parsed || llmOutput;
                }
              } catch (e) {
                console.warn('解析 llmOutput 失败:', e);
              }
              sendEvent({
                type: 'page_done',
                page: latestPanel.pageNum,
                summary: parsedData.event_summary || '',
                panelData: parsedData,
                prompt: latestPanel.prompt || '',
              });
            }
            lastProcessed = chapter.processed;
          }

          // 如果状态变化
          if (chapter.status !== lastStatus) {
            sendEvent({ type: 'status_change', status: chapter.status });
            lastStatus = chapter.status;

            if (chapter.status === 'done') {
              sendEvent({ type: 'chapter_done' });
              clearInterval(pollInterval);
              controller.close();
            }
          }
        } catch (error) {
          console.error('SSE poll error:', error);
        }
      }, 1000);

      // 清理函数
      request.signal.addEventListener('abort', () => {
        clearInterval(pollInterval);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
