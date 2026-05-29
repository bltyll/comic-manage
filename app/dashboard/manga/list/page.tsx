'use client';

import { useEffect, useState } from 'react';
import { Table, Button, Space, message, Popconfirm, Modal, Form, Input, Dropdown, Tag, Upload } from 'antd';
import { PlusOutlined, DeleteOutlined, FileTextOutlined, MoreOutlined, PlayCircleOutlined, UploadOutlined, InboxOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import type { UploadFile } from 'antd/es/upload/interface';

interface Chapter {
  id: string;
  chapterNum: number;
  status: string;
  totalImages: number;
  processed: number;
}

interface Manga {
  id: string;
  title: string;
  author?: string;
  createdAt: string;
  chapters: Chapter[];
}

export default function MangaListPage() {
  const [mangas, setMangas] = useState<Manga[]>([]);
  const [loading, setLoading] = useState(true);
  const [addChapterModal, setAddChapterModal] = useState<{ open: boolean; mangaId: string; mangaTitle: string } | null>(null);
  const [images, setImages] = useState<UploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [form] = Form.useForm();
  const router = useRouter();

  const fetchMangas = async () => {
    try {
      const res = await fetch('/api/manga');
      const data = await res.json();
      setMangas(data);
    } catch (error) {
      message.error('获取漫画列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMangas();
  }, []);

  const handleDeleteManga = async (id: string) => {
    try {
      await fetch(`/api/manga/${id}`, { method: 'DELETE' });
      message.success('删除成功');
      fetchMangas();
    } catch {
      message.error('删除失败');
    }
  };

  const handleDeleteChapter = async (id: string) => {
    try {
      await fetch(`/api/chapter/${id}`, { method: 'DELETE' });
      message.success('删除成功');
      fetchMangas();
    } catch {
      message.error('删除失败');
    }
  };

  const handleAddChapter = async (values: { chapterNum: number; totalImages: number }) => {
    if (!addChapterModal) return;

    // 如果有图片，先上传
    if (images.length > 0) {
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

        // 先创建章节
        const res = await fetch('/api/chapter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mangaId: addChapterModal.mangaId,
            chapterNum: values.chapterNum,
            totalImages: imageDataList.length,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || '创建章节失败');
        }

        const chapter = await res.json();
        console.log('章节创建成功:', chapter);

        // 调用解析 API
        await fetch(`/api/chapter/${chapter.id}/parse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ images: imageDataList }),
        });

        message.success('章节创建成功并开始解析');
        setAddChapterModal(null);
        setImages([]);
        form.resetFields();
        await router.push(`/dashboard/chapter/${chapter.id}`);
      } catch (err) {
        message.error((err as Error).message || '创建章节失败');
      } finally {
        setUploading(false);
      }
    } else {
      // 没有图片，普通的创建章节
      try {
        const res = await fetch('/api/chapter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mangaId: addChapterModal.mangaId,
            chapterNum: values.chapterNum,
            totalImages: 0,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || '创建章节失败');
        }

        const chapter = await res.json();
        console.log('章节创建成功:', chapter);
        message.success('章节创建成功');
        setAddChapterModal(null);
        form.resetFields();
        await router.push(`/dashboard/chapter/${chapter.id}`);
      } catch (err) {
        message.error((err as Error).message || '创建章节失败');
      }
    }
  };

  const getStatusTag = (status: string) => {
    const map: Record<string, { color: string; text: string }> = {
      pending: { color: 'default', text: '等待' },
      analyzing: { color: 'processing', text: '解析中' },
      generating: { color: 'processing', text: '生成中' },
      done: { color: 'success', text: '已完成' },
      failed: { color: 'error', text: '失败' },
    };
    const item = map[status] || { color: 'default', text: status };
    return <Tag color={item.color}>{item.text}</Tag>;
  };

  const expandedRowRender = (record: Manga) => {
    const columns = [
      { title: '章节', dataIndex: 'chapterNum', key: 'chapterNum', render: (n: number) => `第 ${n} 话` },
      {
        title: '进度',
        key: 'progress',
        render: (_: unknown, r: Chapter) => `${r.processed} / ${r.totalImages}`,
      },
      { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => getStatusTag(s) },
      {
        title: '操作',
        key: 'action',
        render: (_: unknown, r: Chapter) => (
          <Space>
            <Button
              size="small"
              icon={<FileTextOutlined />}
              onClick={() => router.push(`/dashboard/chapter/${r.id}`)}
            >
              查看
            </Button>
            {r.status === 'pending' && (
              <Button
                size="small"
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={() => router.push(`/dashboard/chapter/${r.id}`)}
              >
                解析
              </Button>
            )}
            <Popconfirm
              title="确认删除该章节？删除后不可恢复"
              onConfirm={() => handleDeleteChapter(r.id)}
            >
              <Button icon={<DeleteOutlined />} danger size="small">
                删除
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ];

    return (
      <div style={{ margin: '8px 0' }}>
        <Table
          columns={columns}
          dataSource={record.chapters}
          rowKey="id"
          pagination={false}
          size="small"
        />
      </div>
    );
  };

  const columns = [
    { title: '标题', dataIndex: 'title', key: 'title' },
    { title: '作者', dataIndex: 'author', key: 'author' },
    {
      title: '章节',
      key: 'chapters',
      render: (_: unknown, record: Manga) => `${record.chapters.length} 话`,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (text: string) => new Date(text).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: Manga) => (
        <Space>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setAddChapterModal({ open: true, mangaId: record.id, mangaTitle: record.title })}
          >
            添加章节
          </Button>
          <Popconfirm
            title="确认删除？删除后不可恢复"
            onConfirm={() => handleDeleteManga(record.id)}
          >
            <Button icon={<DeleteOutlined />} danger size="small">
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>漫画库</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/dashboard/manga/new')}>
          新建漫画
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={mangas}
        rowKey="id"
        loading={loading}
        expandable={{ expandedRowRender }}
        pagination={false}
      />

      <Modal
        title={`为《${addChapterModal?.mangaTitle}》添加章节`}
        open={addChapterModal?.open}
        onCancel={() => { setAddChapterModal(null); setImages([]); form.resetFields(); }}
        onOk={() => form.submit()}
        okText={images.length > 0 ? '创建并开始解析' : '创建章节'}
        confirmLoading={uploading}
      >
        <Form form={form} layout="vertical" onFinish={handleAddChapter}>
          <Form.Item
            name="chapterNum"
            label="章节号"
            rules={[{ required: true, message: '请输入章节号' }]}
          >
            <Input type="number" placeholder="例如：1" min={1} />
          </Form.Item>
        </Form>
        <div style={{ marginTop: 16 }}>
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
        </div>
      </Modal>
    </div>
  );
}
