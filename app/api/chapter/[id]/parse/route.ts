import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { runChapterPipeline } from '@/lib/pipeline';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { images } = body;

    if (!images || !Array.isArray(images) || images.length === 0) {
      return NextResponse.json(
        { error: '缺少图片数据' },
        { status: 400 }
      );
    }

    // 验证章节存在
    const chapter = await db.chapter.findUnique({
      where: { id: params.id },
      include: { panels: { orderBy: { pageNum: 'asc' } } },
    });

    if (!chapter) {
      return NextResponse.json({ error: '章节不存在' }, { status: 404 });
    }

    console.log(`[Parse API] 章节 ${params.id}, 当前 totalImages=${chapter.totalImages}, processed=${chapter.processed}, status=${chapter.status}, panels数量=${chapter.panels.length}`);

    // 计算起始页码（追加模式下从最后一页+1开始）
    const existingPages = chapter.panels.length;
    const startPageNum = existingPages > 0 ? chapter.panels[existingPages - 1].pageNum : 0;

    console.log(`[Parse API] 已存在 ${existingPages} 页, 新增 ${images.length} 张图片, 起始页码: ${startPageNum}`);
    const newImages = images.map((img: { pageNum: number; base64: string }, idx: number) => ({
      ...img,
      pageNum: startPageNum + idx + 1,
    }));

    // 计算新的总图片数
    // 如果是首次上传（panels为空），用新图片的数量；否则累加
    let newTotalImages: number;
    if (existingPages === 0) {
      // 首次上传，用新图片数量
      newTotalImages = newImages.length;
    } else {
      // 追加上传，累加
      newTotalImages = chapter.totalImages + newImages.length;
    }

    // 验证更新
    console.log(`[Parse API] 即将更新: totalImages ${chapter.totalImages} -> ${newTotalImages}`);

    // 如果首次上传或重新解析，重置 processed
    const resetProcessed = existingPages === 0;

    const updatedChapter = await db.chapter.update({
      where: { id: params.id },
      data: {
        totalImages: newTotalImages,
        status: newImages.length > 0 ? 'pending' : chapter.status,
        processed: resetProcessed ? 0 : chapter.processed,
      },
    });

    console.log(`[Parse API] 更新后验证: totalImages=${updatedChapter.totalImages}, status=${updatedChapter.status}`);

    // 异步启动流水线（传入调整过页码的新图片）
    runChapterPipeline(params.id, newImages, (event) => {
      console.log('Pipeline event:', event);
    }, existingPages).catch((err) => {
      console.error('Pipeline execution error:', err);
    });

    return NextResponse.json({ success: true, message: '解析已开始' });
  } catch (error) {
    console.error('启动解析失败:', error);
    return NextResponse.json({ error: '启动失败' }, { status: 500 });
  }
}
