'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, Progress, List, Empty, Spin, Drawer, Button, Descriptions, Tag, Table, Collapse, Space, Upload, message, Modal, Slider, Input } from 'antd';
import { TeamOutlined, CheckCircleOutlined, LoadingOutlined, ArrowLeftOutlined, UploadOutlined, InboxOutlined, FileTextOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';

interface Chapter {
  id: string;
  chapterNum: number;
  status: string;
  totalImages: number;
  processed: number;
  rollingSummary: string;
  recentEvents: string;
  mangaId: string;
  manga: { title: string; relations: string; author?: string };
  panels: Panel[];
}

interface Panel {
  id: string;
  pageNum: number;
  llmOutput: string;
  image: string;
  prompt: string;
}

interface Character {
  id: string;
  registryId: string;
  name: string | null;
  gender: string | null;
  identity: string | null;
  personality: string;
  features: string;
  typicalEmotion: string | null;
  lastSeenPage: number;
}

interface LogEvent {
  type: string;
  page?: number;
  summary?: string;
  error?: string;
  status?: string;
  msg?: string;
  timestamp: string;
  prompt?: string;
  panelData?: any;
}

export default function ChapterPage() {
  const params = useParams();
  const router = useRouter();
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [panelDetails, setPanelDetails] = useState<Record<number, any>>({});
  const [rawResponses, setRawResponses] = useState<Record<number, string>>({});
  const [prompts, setPrompts] = useState<Record<number, string>>({});
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [images, setImages] = useState<UploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [commentaryText, setCommentaryText] = useState<string>('');
  const [commentaryStreaming, setCommentaryStreaming] = useState(false);
  const [commentaryLength, setCommentaryLength] = useState<[number, number]>([800, 1500]);
  const [commentaryPrompt, setCommentaryPrompt] = useState<string>('');
  const [sampleText, setSampleText] = useState<string>('');
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const fetchIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchChapter = useCallback(async () => {
    try {
      const res = await fetch(`/api/chapter/${params.id}`);
      if (!res.ok) {
        if (res.status === 404) {
          setChapter(null);
        }
        setLoading(false);
        return;
      }
      const data = await res.json();

      // 解析 panel 数据
      if (data.panels) {
        const details: Record<number, any> = {};
        const raw: Record<number, string> = {};
        const promptMap: Record<number, string> = {};
        data.panels.forEach((p: Panel) => {
          try {
            if (!p.llmOutput || p.llmOutput === 'pending') return;
            const parsed = JSON.parse(p.llmOutput);
            // 新格式: { parsed, raw } 或旧格式直接是 parsed 对象
            if (parsed.parsed) {
              details[p.pageNum] = parsed.parsed;
              raw[p.pageNum] = parsed.raw;
            } else {
              details[p.pageNum] = parsed;
            }
          } catch (e) {
            console.warn(`解析 Panel ${p.pageNum} 失败:`, e);
          }
          // 从 panel 获取 prompt
          if (p.prompt) {
            promptMap[p.pageNum] = p.prompt;
          }
        });
        setPanelDetails(details);
        setRawResponses(raw);
        setPrompts(promptMap);
      }

      setChapter(data);
      setLoading(false);
    } catch (error) {
      console.error('获取章节失败:', error);
      setLoading(false);
    }
  }, [params.id]);

  const fetchCharacters = useCallback(async () => {
    if (!chapter?.mangaId) return;
    try {
      const res = await fetch(`/api/manga/${chapter.mangaId}`);
      if (!res.ok) return;
      const data = await res.json();
      setCharacters(data.characters || []);
    } catch (error) {
      console.error('获取角色失败:', error);
    }
  }, [chapter?.mangaId]);

  useEffect(() => {
    fetchChapter();
  }, [fetchChapter]);

  useEffect(() => {
    if (chapter?.mangaId) {
      fetchCharacters();
    }
  }, [fetchCharacters]);

  // 上传图片并开始解析
  const handleUpload = async () => {
    if (images.length === 0) {
      message.warning('请先上传图片');
      return;
    }
    if (!chapter) return;

    setUploading(true);

    try {
      // 将图片转为 base64
      const imageDataList: { pageNum: number; base64: string }[] = [];

      for (let i = 0; i < images.length; i++) {
        const file = images[i].originFileObj;
        if (!file) continue;

        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.readAsDataURL(file);
        });

        imageDataList.push({ pageNum: i + 1, base64 });
      }

      // 调用解析 API
      const res = await fetch(`/api/chapter/${chapter.id}/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: imageDataList }),
      });

      if (!res.ok) throw new Error('解析失败');

      message.success('开始解析，请等待...');
      setUploadModalOpen(false);
      setImages([]);
      fetchChapter(); // 刷新数据
    } catch (error) {
      message.error('上传失败');
      console.error(error);
    } finally {
      setUploading(false);
    }
  };

  // 生成总结
  const handleGenerateSummary = async () => {
    if (!chapter) return;
    try {
      const res = await fetch(`/api/manga/${chapter.mangaId}`);
      if (!res.ok) return;
      const manga = await res.json();

      const { buildSummaryForLLM } = await import('@/lib/preprocessor');
      const summary = buildSummaryForLLM(
        manga,
        characters,
        chapter.panels,
        chapter.rollingSummary,
        JSON.parse(chapter.recentEvents || '[]')
      );
      console.log('========== 总结数据 ==========');
      console.log(summary);
      console.log('========== 结束 ==========');
      message.success('总结已输出到控制台');
    } catch (error) {
      console.error('生成总结失败:', error);
      message.error('生成总结失败');
    }
  };

  // 生成解说文案
  const handleGenerateCommentary = async () => {
    if (!chapter) return;
    setCommentaryText('');
    setCommentaryStreaming(true);

    try {
      const res = await fetch(`/api/chapter/${chapter.id}/commentary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minLength: commentaryLength[0],
          maxLength: commentaryLength[1],
          sampleText,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        message.error(errorData.error || '生成失败');
        if (errorData.details) {
          console.error('详细错误:', errorData.details);
        }
        setCommentaryStreaming(false);
        return;
      }

      const data = await res.json();
      console.log('========== API 返回数据 ==========');
      console.log('raw:', data.raw);
      console.log('commentary:', data.commentary);
      console.log('text:', data.text);
      console.log('==================================');
      let text = data.commentary || data.text || '';
      // 替换转义的换行符为真正的换行
      text = text.replace(/\\n/g, '\n').replace(/\\"/g, '"');
      setCommentaryText(text);
      console.log('========== 文案 Prompt ==========');
      console.log(data.prompt);
      console.log('========== 结束 ==========');
      setCommentaryPrompt('');
      setCommentaryStreaming(false);
    } catch (error) {
      console.error('生成解说文案失败:', error);
      message.error('生成解说文案失败');
      setCommentaryStreaming(false);
    }
  };

  // 连接 SSE
  useEffect(() => {
    if (!params.id) return;

    // 清理旧的连接
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    if (fetchIntervalRef.current) {
      clearInterval(fetchIntervalRef.current);
    }

    const eventSource = new EventSource(`/api/chapter/${params.id}/stream`);
    eventSourceRef.current = eventSource;

    let connected = true;

    eventSource.onmessage = (e) => {
      if (!connected) return;
      const data = JSON.parse(e.data);
      const event: LogEvent = { ...data, timestamp: new Date().toLocaleTimeString() };
      setLogs((prev) => [...prev.slice(-99), event]);

      // 解析完成后不再处理事件
      if (data.type === 'chapter_done' || data.type === 'done') {
        connected = false;
        eventSource.close();
        fetchChapter(); // 最后再获取一次完整数据
        return;
      }

      // 实时更新分镜解析结果
      if (data.type === 'page_done' && data.panelData) {
        setPanelDetails(prev => ({
          ...prev,
          [data.page]: data.panelData
        }));
        if (data.prompt) {
          setPrompts(prev => ({
            ...prev,
            [data.page]: data.prompt
          }));
        }
      }

      // 实时更新 prompt
      if (data.type === 'page_start' && data.prompt) {
        setPrompts(prev => ({
          ...prev,
          [data.page]: data.prompt
        }));
      }

      // page_done 时也更新 prompt
      if (data.type === 'page_done' && data.prompt) {
        setPrompts(prev => ({
          ...prev,
          [data.page]: data.prompt
        }));
      }

      if (data.type === 'page_start' || data.type === 'status_change' || data.type === 'page_done') {
        fetchChapter();
        fetchCharacters();
      }
    };

    eventSource.onerror = () => {
      connected = false;
      eventSource.close();
    };

    return () => {
      connected = false;
      eventSource.close();
      if (fetchIntervalRef.current) {
        clearInterval(fetchIntervalRef.current);
      }
    };
  }, [params.id, fetchChapter, fetchCharacters]);

  // 轮询获取最新进度（仅在解析中时）
  useEffect(() => {
    if (!chapter) return;

    // 解析完成后停止轮询
    if (chapter.status === 'done' || chapter.status === 'failed') {
      if (fetchIntervalRef.current) {
        clearInterval(fetchIntervalRef.current);
        fetchIntervalRef.current = null;
      }
      return;
    }

    // 清除旧的 interval，防止重复
    if (fetchIntervalRef.current) {
      clearInterval(fetchIntervalRef.current);
    }

    // 解析中，每3秒轮询
    fetchIntervalRef.current = setInterval(() => {
      fetchChapter();
      fetchCharacters();
    }, 3000);

    return () => {
      if (fetchIntervalRef.current) {
        clearInterval(fetchIntervalRef.current);
        fetchIntervalRef.current = null;
      }
    };
  }, [chapter?.status, fetchChapter, fetchCharacters]);

  const progress =
    chapter && chapter.totalImages > 0
      ? Math.round((chapter.processed / chapter.totalImages) * 100)
      : 0;

  const getStatusText = (status: string) => {
    const map: Record<string, string> = {
      pending: '等待解析',
      analyzing: '解析中',
      generating: '生成文案',
      done: '已完成',
      failed: '失败',
    };
    return map[status] || status;
  };

  const getStatusTag = (status: string) => {
    const map: Record<string, { color: string; icon?: React.ReactNode }> = {
      pending: { color: 'default' },
      analyzing: { color: 'processing', icon: <LoadingOutlined /> },
      generating: { color: 'processing', icon: <LoadingOutlined /> },
      done: { color: 'success', icon: <CheckCircleOutlined /> },
      failed: { color: 'error' },
    };
    const item = map[status] || { color: 'default' };
    return <Tag color={item.color} icon={item.icon}>{getStatusText(status)}</Tag>;
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 50 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!chapter) {
    return <Empty description="章节不存在" />;
  }

  const characterColumns = [
    { title: 'ID', dataIndex: 'registryId', key: 'registryId', width: 80 },
    { title: '名字', dataIndex: 'name', key: 'name', render: (n: string | null) => n || '未知' },
    { title: '性别', dataIndex: 'gender', key: 'gender', render: (g: string | null) => g || '未知' },
    { title: '性格', dataIndex: 'personality', key: 'personality', render: (p: string) => {
      try { return JSON.parse(p).join(',') || '未知'; } catch { return '未知'; }
    }},
    { title: '典型情绪', dataIndex: 'typicalEmotion', key: 'typicalEmotion', render: (e: string | null) => e || '未知' },
    { title: '最后出现', dataIndex: 'lastSeenPage', key: 'lastSeenPage', render: (p: number) => `P${p}` },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/dashboard/manga/list')}>
            返回漫画库
          </Button>
          {(chapter.status === 'pending' || chapter.status === 'done') && (
            <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadModalOpen(true)}>
              {chapter.processed === 0 ? '上传图片开始解析' : '继续添加图片'}
            </Button>
          )}
          <Button onClick={handleGenerateSummary} icon={<FileTextOutlined />}>
            总结
          </Button>
          <span style={{ fontSize: 12, color: '#666', margin: '0 8px' }}>
            字数 {commentaryLength[0]}-{commentaryLength[1]}
          </span>
          <Slider
            range
            min={300}
            max={3000}
            step={100}
            value={commentaryLength}
            onChange={(val) => setCommentaryLength(val)}
            style={{ width: 120 }}
          />
          <Button onClick={handleGenerateCommentary} icon={<FileTextOutlined />} loading={commentaryStreaming}>
            生成解说文案
          </Button>
          {sampleText && (
            <Tag color="blue" style={{ marginLeft: 8 }}>已设置示例文案</Tag>
          )}
          <Button onClick={() => setSampleModalOpen(true)} icon={<FileTextOutlined />}>
            {sampleText ? '修改示例文案' : '示例文案'}
          </Button>
        </Space>
      </div>
      <Card
        title={`第 ${chapter.chapterNum} 话 - ${chapter.manga.title}`}
        extra={
          <Space>
            <Button onClick={fetchChapter}>刷新</Button>
            <Button icon={<TeamOutlined />} onClick={() => setDrawerOpen(true)}>
              角色图谱 ({characters.length})
            </Button>
          </Space>
        }
      >
        <Descriptions column={2}>
          <Descriptions.Item label="状态">{getStatusTag(chapter.status)}</Descriptions.Item>
          <Descriptions.Item label="进度">
            {chapter.processed} / {chapter.totalImages} 页
          </Descriptions.Item>
        </Descriptions>

        <Progress
          percent={progress}
          status={chapter.status === 'done' ? 'success' : 'active'}
          format={() => `${progress}%`}
          strokeColor={chapter.status === 'done' ? '#52c41a' : '#1890ff'}
          style={{ marginTop: 16 }}
        />

        {chapter.rollingSummary && chapter.rollingSummary !== '故事起始阶段' && (
          <Card size="small" style={{ marginTop: 16 }} type="inner">
            <p style={{ margin: 0 }}>
              <strong>剧情摘要：</strong>
              {chapter.rollingSummary}
            </p>
          </Card>
        )}

        {commentaryText && (
          <Card size="small" style={{ marginTop: 16 }} type="inner" title="解说文案">
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
              {commentaryText}
            </pre>
          </Card>
        )}

        {commentaryPrompt && (
          <Card size="small" style={{ marginTop: 16 }} type="inner" title="发送给 LLM 的 Prompt">
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0, fontSize: 11, background: '#f5f5f5', padding: 8 }}>
              {commentaryPrompt}
            </pre>
          </Card>
        )}

        {(() => {
          const relations = JSON.parse(chapter.manga.relations || '[]') as string[];
          if (relations.length === 0) return null;
          return (
            <Card size="small" style={{ marginTop: 16 }} type="inner">
              <p style={{ margin: 0 }}>
                <strong>人物关系：</strong>
              </p>
              <ul style={{ margin: '8px 0 0 0', paddingLeft: 20 }}>
                {relations.map((rel, idx) => {
                  const parts = rel.split(':');
                  if (parts.length < 3) return null;
                  const [from, type, to] = parts;
                  return (
                    <li key={idx}>
                      {from} 是 {to} 的{type}
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })()}

        {/* 图片画廊 */}
        {chapter.panels && chapter.panels.length > 0 && (
          <Card title="已上传图片" size="small" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {chapter.panels.map((panel) => (
                <div
                  key={panel.id}
                  onClick={() => {
                    setPreviewImage(panel.image);
                    setPreviewVisible(true);
                  }}
                  style={{
                    width: 100,
                    height: 140,
                    overflow: 'hidden',
                    borderRadius: 4,
                    border: '1px solid #d9d9d9',
                    cursor: 'pointer',
                    position: 'relative',
                  }}
                >
                  <img
                    src={panel.image}
                    alt={`第${panel.pageNum}页`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <div style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background: 'rgba(0,0,0,0.6)',
                    color: 'white',
                    fontSize: 12,
                    textAlign: 'center',
                    padding: '2px 0',
                  }}>
                    P{panel.pageNum}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </Card>

      {/* 解析结果预览 */}
      {chapter.panels && chapter.panels.length > 0 && (
        <Card title="分镜解析结果" style={{ marginTop: 16 }}>
          <Collapse
            items={chapter.panels.map((panel) => {
              const detail = panelDetails[panel.pageNum];
              const raw = rawResponses[panel.pageNum];
              const prompt = prompts[panel.pageNum];
              return {
                key: panel.id,
                label: `第 ${panel.pageNum} 页 - ${detail?.event_summary || '无摘要'}`,
                children: (
                  <div>
                    {prompt && (
                      <Collapse ghost size="small" items={[{
                        key: 'prompt',
                        label: '📝 发送给 MCP 的 Prompt',
                        children: <pre style={{ fontSize: 11, background: '#f0f0f0', padding: 8, overflow: 'auto', maxHeight: 300, whiteSpace: 'pre-wrap' }}>{prompt}</pre>
                      }]} />
                    )}
                    {detail ? (
                      <>
                        <p><strong>基调：</strong>{detail.emotional_tone || '无'}</p>
                        <p><strong>时间线：</strong>{detail.timeline?.type || '无'}</p>
                        <p><strong>核心动作：</strong>{detail.event_summary || '无'}</p>
                        <p><strong>出现角色：</strong></p>
                        <ul>
                          {(detail.characters || []).map((c: any) => (
                            <li key={c.id}>{c.name || c.id} ({c.emotion})</li>
                          ))}
                        </ul>
                        <p><strong>台词/心理：</strong></p>
                        <ul>
                          {(detail.text_elements || [])
                            .filter((t: any) => ['dialog', 'thought'].includes(t.type))
                            .map((t: any, i: number) => (
                              <li key={i}><strong>{t.speaker_id}:</strong> {t.content}</li>
                            ))}
                        </ul>
                      </>
                    ) : (
                      <p>正在解析中...</p>
                    )}
                    {raw && (
                      <Collapse ghost size="small" items={[{
                        key: 'raw',
                        label: '📄 MCP 原始响应',
                        children: <pre style={{ fontSize: 11, background: '#f5f5f5', padding: 8, overflow: 'auto', maxHeight: 300 }}>{raw}</pre>
                      }]} />
                    )}
                  </div>
                ),
              };
            })}
          />
        </Card>
      )}

      <Card title="解析日志" style={{ marginTop: 16 }}>
        <List
          size="small"
          dataSource={logs}
          renderItem={(item) => (
            <List.Item>
              <span style={{ color: '#999', marginRight: 8 }}>[{item.timestamp}]</span>
              {item.type === 'page_start' && (
                <div>
                  <div>⏳ 开始解析第 {item.page} 页</div>
                  {prompts[item.page!] && (
                    <pre style={{ fontSize: 10, background: '#f5f5f5', padding: 8, marginTop: 4, maxHeight: 200, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                      {prompts[item.page!]}
                    </pre>
                  )}
                </div>
              )}
              {item.type === 'page_done' && `✅ 第 ${item.page} 页完成: ${item.summary || '无摘要'}`}
              {item.type === 'page_failed' && `❌ 第 ${item.page} 页失败: ${item.error}`}
              {item.type === 'status_change' && `🔄 状态变更为: ${getStatusText(item.status || '')}`}
              {item.type === 'chapter_done' && '🎉 章节解析完成！'}
              {item.type === 'connected' && '✓ 已连接服务器'}
              {item.type === 'generating_copy' && `📝 ${item.msg}`}
              {item.type === 'error' && `❌ 错误: ${item.error}`}
            </List.Item>
          )}
          locale={{ emptyText: '暂无日志，请点击"解析"开始' }}
        />
      </Card>

      <Drawer
        title={<span>角色图谱 <Button size="small" onClick={fetchCharacters}>刷新</Button></span>}
        placement="right"
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
        width={700}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {characters.map((char) => {
            let personality: string[] = [];
            let features: string[] = [];
            try { personality = JSON.parse(char.personality || '[]'); } catch {}
            try { features = JSON.parse(char.features || '[]'); } catch {}

            return (
              <Card key={char.id} size="small" title={`${char.registryId}: ${char.name || '未知'}`}>
                <p><strong>性别：</strong>{char.gender || '未知'}</p>
                {char.identity && <p><strong>身份：</strong>{char.identity}</p>}
                <p><strong>性格：</strong>{personality.join(', ') || '未知'}</p>
                <p><strong>典型情绪：</strong>{char.typicalEmotion || '未知'}</p>
                <p><strong>外貌特征：</strong>{features.join(', ') || '未知'}</p>
                <p><strong>最后出现：</strong>第{char.lastSeenPage}页</p>
              </Card>
            );
          })}
        </div>

        {characters.length === 0 && (
          <div style={{ textAlign: 'center', padding: 20, color: '#999' }}>
           暂无角色数据
          </div>
        )}
      </Drawer>

      <Modal
        title="上传章节图片"
        open={uploadModalOpen}
        onCancel={() => { setUploadModalOpen(false); setImages([]); }}
        onOk={handleUpload}
        okText="开始解析"
        confirmLoading={uploading}
      >
        <Upload.Dragger
          fileList={images}
          onChange={({ fileList }) => setImages(fileList)}
          beforeUpload={() => false}
          accept="image/*"
          multiple
          showUploadList={{
            showPreviewIcon: true,
            showRemoveIcon: true,
          }}
          listType="picture-card"
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽图片上传</p>
          <p className="ant-upload-hint">支持多张图片，将按顺序解析</p>
        </Upload.Dragger>
        {images.length > 0 && (
          <p style={{ marginTop: 16 }}>已选择 {images.length} 张图片</p>
        )}
      </Modal>

      {/* 示例文案 Modal */}
      <Modal
        title="示例文案"
        open={sampleModalOpen}
        onCancel={() => setSampleModalOpen(false)}
        onOk={() => setSampleModalOpen(false)}
        okText="确定"
        footer={null}
      >
        <p style={{ marginBottom: 8 }}>请输入示例文案，生成时会参考此风格：</p>
        <Input.TextArea
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          placeholder="在此粘贴示例文案..."
          rows={10}
          style={{ width: '100%' }}
        />
        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <Button type="primary" onClick={() => setSampleModalOpen(false)}>确定</Button>
          <Button onClick={() => { setSampleText(''); setSampleModalOpen(false); }}>清除</Button>
        </div>
      </Modal>

      {/* 图片预览 Modal */}
      <Modal
        open={previewVisible}
        onCancel={() => setPreviewVisible(false)}
        footer={null}
        width={800}
        centered
      >
        {previewImage && (
          <img
            src={previewImage}
            alt="预览"
            style={{ width: '100%', height: 'auto' }}
          />
        )}
      </Modal>
    </div>
  );
}
