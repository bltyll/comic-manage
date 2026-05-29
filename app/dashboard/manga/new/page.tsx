'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Form, Input, Upload, Button, message, Card, List, Image, Select } from 'antd';
import { UploadOutlined, DeleteOutlined, InboxOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';

export default function NewMangaPage() {
  const [form] = Form.useForm();
  const [uploading, setUploading] = useState(false);
  const [images, setImages] = useState<UploadFile[]>([]);
  const [mangaId, setMangaId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const router = useRouter();

  const handleCreateManga = async () => {
    try {
      const values = await form.validateFields();
      const res = await fetch('/api/manga', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const manga = await res.json();
      setMangaId(manga.id);
      message.success('漫画创建成功');
      return manga.id;
    } catch {
      message.error('创建漫画失败');
      return null;
    }
  };

  const handleCreateChapter = async (mangaId: string) => {
    try {
      const res = await fetch('/api/chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mangaId,
          chapterNum: 1,
          totalImages: images.length,
        }),
      });
      const chapter = await res.json();
      setChapterId(chapter.id);
      message.success('章节创建成功');
      return chapter.id;
    } catch {
      message.error('创建章节失败');
      return null;
    }
  };

  const handleUpload = async () => {
    if (images.length === 0) {
      message.warning('请先上传图片');
      return;
    }

    setUploading(true);

    try {
      let currentMangaId = mangaId;
      if (!currentMangaId) {
        currentMangaId = await handleCreateManga();
        if (!currentMangaId) throw new Error('创建漫画失败');
      }

      let currentChapterId = chapterId;
      if (!currentChapterId) {
        currentChapterId = await handleCreateChapter(currentMangaId);
        if (!currentChapterId) throw new Error('创建章节失败');
      }

      // 将图片转为 base64 并保存到服务器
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
      const res = await fetch(`/api/chapter/${currentChapterId}/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: imageDataList }),
      });

      if (!res.ok) throw new Error('解析失败');

      message.success('开始解析，请前往章节页面查看进度');
      router.push(`/dashboard/chapter/${currentChapterId}`);
    } catch (error) {
      message.error('上传失败');
      console.error(error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <h2>新建漫画</h2>
      <Card style={{ marginBottom: 16 }}>
        <Form form={form} layout="vertical">
          <Form.Item
            name="title"
            label="漫画标题"
            rules={[{ required: true, message: '请输入漫画标题' }]}
          >
            <Input placeholder="请输入漫画标题" />
          </Form.Item>
          <Form.Item name="author" label="作者">
            <Input placeholder="请输入作者（可选）" />
          </Form.Item>
          <Form.Item name="genre" label="类别">
            <Select
              mode="tags"
              placeholder="请选择或输入类别"
              allowClear
              style={{ width: '100%' }}
            >
              <Select.Option value="恋爱">恋爱</Select.Option>
              <Select.Option value="喜剧">喜剧</Select.Option>
              <Select.Option value="悬疑">悬疑</Select.Option>
              <Select.Option value="恐怖">恐怖</Select.Option>
              <Select.Option value="冒险">冒险</Select.Option>
              <Select.Option value="科幻">科幻</Select.Option>
              <Select.Option value="奇幻">奇幻</Select.Option>
              <Select.Option value="校园">校园</Select.Option>
              <Select.Option value="都市">都市</Select.Option>
              <Select.Option value="总裁">总裁</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="summary" label="简介">
            <Input.TextArea placeholder="请输入漫画简介（可选）" rows={3} />
          </Form.Item>
        </Form>
      </Card>

      <Card title="上传章节图片">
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
          <div style={{ marginTop: 16 }}>
            <p>已选择 {images.length} 张图片</p>
          </div>
        )}

        <Button
          type="primary"
          onClick={handleUpload}
          loading={uploading}
          disabled={images.length === 0}
          style={{ marginTop: 16 }}
          icon={<UploadOutlined />}
        >
          {uploading ? '解析中...' : '开始解析'}
        </Button>
      </Card>
    </div>
  );
}
