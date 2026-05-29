'use client';

import { useState } from 'react';
import { Card, Upload, Button, InputNumber, Space, List, Divider, Modal, notification, Tabs } from 'antd';
import { UploadOutlined, DownloadOutlined, DeleteOutlined, ExpandOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

// ==================== 图片工具 Tab ====================

interface ImageItem {
  uid: string;
  name: string;
  url: string;
  base64: string;
  bottomPadding: number;
  cropBottom: number;
  processedUrl?: string;
}

function ImageToolsTab() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [globalPadding, setGlobalPadding] = useState<number>(100);
  const [globalCrop, setGlobalCrop] = useState<number>(0);
  const [downloading, setDownloading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  const handleUpload = async () => {
    if (fileList.length === 0) {
      notification.warning('请先上传图片');
      return;
    }

    const newImages: ImageItem[] = [];

    for (const file of fileList) {
      if (!file.originFileObj) continue;

      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsDataURL(file.originFileObj);
      });

      newImages.push({
        uid: file.uid,
        name: file.name,
        url: URL.createObjectURL(file.originFileObj),
        base64,
        bottomPadding: globalPadding,
        cropBottom: globalCrop,
      });
    }

    setImages(newImages);
    notification.success(`已添加 ${newImages.length} 张图片`);
  };

  const handleRemove = (uid: string) => {
    setImages((prev) => {
      const img = prev.find((i) => i.uid === uid);
      if (img) URL.revokeObjectURL(img.url);
      return prev.filter((i) => i.uid !== uid);
    });
  };

  const cropBottomFromImage = async (base64: string, pixels: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const cropHeight = Math.round(pixels);
        canvas.width = img.width;
        canvas.height = img.height - cropHeight;
        ctx.drawImage(img, 0, 0, img.width, img.height - cropHeight, 0, 0, img.width, img.height - cropHeight);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = base64;
    });
  };

  const addBottomPadding = async (base64: string, padding: number): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const paddingHeight = Math.round(padding);
        canvas.width = img.width;
        canvas.height = img.height + paddingHeight;
        ctx.fillStyle = 'white';
        ctx.drawImage(img, 0, 0);
        ctx.fillRect(0, img.height, img.width, paddingHeight);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = base64;
    });
  };

  const generateProcessedUrl = async (img: ImageItem): Promise<string> => {
    let processed = img.base64;
    if (img.cropBottom > 0) {
      processed = await cropBottomFromImage(processed, img.cropBottom);
    }
    if (img.bottomPadding > 0) {
      processed = await addBottomPadding(processed, img.bottomPadding);
    }
    return processed;
  };

  const applyPaddingOnly = async (base64: string, padding: number): Promise<string> => {
    if (padding <= 0) return base64;
    return addBottomPadding(base64, padding);
  };

  const handleBatchDownload = async () => {
    if (images.length === 0) {
      notification.warning('请先上传图片');
      return;
    }

    setDownloading(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder('images-with-padding');

      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        let processed = img.base64;
        if (img.cropBottom > 0) {
          processed = await cropBottomFromImage(processed, img.cropBottom);
        }
        processed = await addBottomPadding(processed, img.bottomPadding);
        const base64Data = processed.split(',')[1];
        const fileName = img.name.replace(/\.[^/.]+$/, '') + '.png';
        folder?.file(fileName, base64Data, { base64: true });
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      saveAs(blob, `images-with-padding-${Date.now()}.zip`);
      notification.success('下载成功');
    } catch (error) {
      console.error('下载失败:', error);
      notification.error('下载失败');
    } finally {
      setDownloading(false);
    }
  };

  const handleSetAllPadding = (padding: number) => {
    setGlobalPadding(padding);
    if (images.length === 0) return;

    setProcessing(true);
    const processNext = async (index: number) => {
      if (index >= images.length) {
        setProcessing(false);
        return;
      }
      const img = images[index];
      const processed = await applyPaddingOnly(img.base64, padding);
      setImages((prev) =>
        prev.map((i, idx) => (idx === index ? { ...i, bottomPadding: padding, processedUrl: processed } : i))
      );
      setTimeout(() => processNext(index + 1), 50);
    };
    processNext(0);
  };

  const handleSetAllCrop = (crop: number) => {
    setGlobalCrop(crop);
    if (images.length === 0) return;

    setProcessing(true);
    const processNext = async (index: number) => {
      if (index >= images.length) {
        setProcessing(false);
        return;
      }
      const img = images[index];
      let processed = img.base64;
      if (crop > 0) {
        processed = await cropBottomFromImage(processed, crop);
      }
      setImages((prev) =>
        prev.map((i, idx) => (idx === index ? { ...i, cropBottom: crop, processedUrl: processed } : i))
      );
      setTimeout(() => processNext(index + 1), 50);
    };
    processNext(0);
  };

  const handleSingleDownload = async (img: ImageItem) => {
    const processed = await generateProcessedUrl(img);
    const link = document.createElement('a');
    link.href = processed;
    link.download = img.name.replace(/\.[^/.]+$/, '') + '.png';
    link.click();
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <Card size="small" type="inner" title="上传图片">
        <Upload.Dragger
          fileList={fileList}
          onChange={({ fileList: newFileList }) => setFileList(newFileList)}
          beforeUpload={() => false}
          multiple
          accept="image/*"
          showUploadList={false}
        >
          <p className="ant-upload-drag-icon">
            <UploadOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽图片上传</p>
          <p className="ant-upload-hint">支持多张图片</p>
        </Upload.Dragger>
        {fileList.length > 0 && (
          <Button type="primary" onClick={handleUpload} style={{ marginTop: 16 }}>
            确认上传 ({fileList.length} 张)
          </Button>
        )}
      </Card>

      <Card size="small" type="inner" title="白边设置">
        <Space>
          <span>底部白边宽度：</span>
          <InputNumber
            min={0}
            max={500}
            value={globalPadding}
            onChange={(val) => setGlobalPadding(val || 0)}
            style={{ width: 100 }}
          />
          <span>px</span>
          <Button type="link" onClick={() => handleSetAllPadding(globalPadding)} loading={processing}>
            应用到所有图片
          </Button>
        </Space>
      </Card>

      <Card size="small" type="inner" title="裁切设置">
        <Space>
          <span>底部裁切宽度：</span>
          <InputNumber
            min={0}
            max={500}
            value={globalCrop}
            onChange={(val) => setGlobalCrop(val || 0)}
            style={{ width: 100 }}
          />
          <span>px</span>
          <Button type="link" onClick={() => handleSetAllCrop(globalCrop)} loading={processing}>
            应用到所有图片
          </Button>
        </Space>
      </Card>

      {images.length > 0 && (
        <Card
          size="small"
          type="inner"
          title={`已上传 ${images.length} 张图片`}
          extra={
            <Button
              type="link"
              danger
              onClick={() => {
                images.forEach((img) => URL.revokeObjectURL(img.url));
                setImages([]);
              }}
              disabled={images.length === 0}
            >
              清空列表
            </Button>
          }
        >
          <List
            grid={{ gutter: 8, column: 5 }}
            dataSource={images}
            renderItem={(item) => (
              <List.Item>
                <Card
                  size="small"
                  cover={
                    <div style={{ position: 'relative', cursor: 'pointer', border: '2px solid #ccc', borderRadius: 4 }} onClick={() => setPreviewImage({ url: item.processedUrl || item.base64, name: item.name })}>
                      <img
                        src={item.processedUrl || item.base64}
                        alt={item.name}
                        style={{
                          width: '100%',
                          height: 80,
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          background: 'rgba(0,0,0,0.5)',
                          borderRadius: 4,
                          padding: '2px 6px',
                          color: '#fff',
                          fontSize: 12,
                        }}
                      >
                        <ExpandOutlined /> 预览
                      </div>
                    </div>
                  }
                  actions={[
                    <DownloadOutlined
                      key="download"
                      onClick={() => handleSingleDownload(item)}
                    />,
                    <DeleteOutlined
                      key="delete"
                      onClick={() => handleRemove(item.uid)}
                    />,
                  ]}
                >
                  <Card.Meta title={item.name} />
                </Card>
              </List.Item>
            )}
          />
        </Card>
      )}

      <Divider />

      <Button
        type="primary"
        icon={<DownloadOutlined />}
        size="large"
        loading={downloading}
        onClick={handleBatchDownload}
        disabled={images.length === 0}
      >
        批量下载 ({images.length} 张)
      </Button>

      <Modal
        open={!!previewImage}
        title={previewImage?.name}
        footer={null}
        onCancel={() => setPreviewImage(null)}
        width="80vw"
        style={{ top: 20 }}
        styles={{ body: { padding: 0, textAlign: 'center' as const } }}
      >
        {previewImage && (
          <div style={{ border: '3px solid #ccc', borderRadius: 4, display: 'inline-block', padding: 8, background: '#f5f5f5' }}>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', display: 'block' }}
            />
          </div>
        )}
      </Modal>
    </Space>
  );
}

// ==================== 高清化 Tab ====================

interface EnhanceItem {
  uid: string;
  name: string;
  url: string;
  base64: string;
  processedUrl?: string;
  processing?: boolean;
}

function ImageEnhanceTab() {
  const [images, setImages] = useState<EnhanceItem[]>([]);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [processing, setProcessing] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  const handleUpload = async () => {
    if (fileList.length === 0) {
      notification.warning('请先上传图片');
      return;
    }

    const newImages: EnhanceItem[] = [];

    for (const file of fileList) {
      if (!file.originFileObj) continue;

      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsDataURL(file.originFileObj);
      });

      newImages.push({
        uid: file.uid,
        name: file.name,
        url: URL.createObjectURL(file.originFileObj),
        base64,
      });
    }

    setImages(newImages);
    notification.success(`已添加 ${newImages.length} 张图片`);
  };

  const handleRemove = (uid: string) => {
    setImages((prev) => {
      const img = prev.find((i) => i.uid === uid);
      if (img) URL.revokeObjectURL(img.url);
      return prev.filter((i) => i.uid !== uid);
    });
  };

  const handleEnhance = async (uid: string) => {
    const img = images.find((i) => i.uid === uid);
    if (!img) return;

    setImages((prev) =>
      prev.map((i) => (i.uid === uid ? { ...i, processing: true } : i))
    );

    try {
      const base64Data = img.base64.split(',')[1];
      console.log('[Enhance] img.base64:', img.base64);
      console.log('[Enhance] base64Data:', base64Data);

      const res = await fetch('/api/tools/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64Data }),
      });

      const responseData = await res.json();
      console.log('[Enhance] Response:', responseData);

      if (!res.ok) throw new Error('增强失败');

      const processed = `data:image/png;base64,${responseData.image}`;

      setImages((prev) =>
        prev.map((i) =>
          i.uid === uid ? { ...i, processing: false, processedUrl: processed } : i
        )
      );
    } catch (error) {
      console.error('[Enhance] Error:', error);
      notification.error('处理失败');
      setImages((prev) =>
        prev.map((i) => (i.uid === uid ? { ...i, processing: false } : i))
      );
    }
  };

  const handleEnhanceAll = () => {
    if (images.length === 0) return;

    setProcessing(true);
    const processNext = async (index: number) => {
      if (index >= images.length) {
        setProcessing(false);
        return;
      }
      const img = images[index];
      if (!img.processedUrl && !img.processing) {
        await handleEnhance(img.uid);
      }
      setTimeout(() => processNext(index + 1), 100);
    };
    processNext(0);
  };

  const handleSingleDownload = async (img: EnhanceItem) => {
    const processed = img.processedUrl || img.base64;
    const link = document.createElement('a');
    link.href = processed;
    link.download = img.name.replace(/\.[^/.]+$/, '') + '.png';
    link.click();
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <Card size="small" type="inner" title="上传图片">
        <Upload.Dragger
          fileList={fileList}
          onChange={({ fileList: newFileList }) => setFileList(newFileList)}
          beforeUpload={() => false}
          multiple
          accept="image/*"
          showUploadList={false}
        >
          <p className="ant-upload-drag-icon">
            <UploadOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽图片上传</p>
          <p className="ant-upload-hint">支持多张图片</p>
        </Upload.Dragger>
        {fileList.length > 0 && (
          <Button type="primary" onClick={handleUpload} style={{ marginTop: 16 }}>
            确认上传 ({fileList.length} 张)
          </Button>
        )}
      </Card>

      {images.length > 0 && (
        <Card
          size="small"
          type="inner"
          title={`已上传 ${images.length} 张图片`}
          extra={
            <Button
              type="link"
              onClick={handleEnhanceAll}
              loading={processing}
            >
              全部处理
            </Button>
          }
        >
          <List
            grid={{ gutter: 8, column: 5 }}
            dataSource={images}
            renderItem={(item) => (
              <List.Item>
                <Card
                  size="small"
                  cover={
                    <div style={{ position: 'relative', cursor: 'pointer', border: '2px solid #ccc', borderRadius: 4 }} onClick={() => setPreviewImage({ url: item.processedUrl || item.base64, name: item.name })}>
                      <img
                        src={item.processedUrl || item.base64}
                        alt={item.name}
                        style={{
                          width: '100%',
                          height: 80,
                          objectFit: 'cover',
                          display: 'block',
                          opacity: item.processedUrl ? 1 : 0.7,
                        }}
                      />
                      {item.processing && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            background: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                          }}
                        >
                          处理中...
                        </div>
                      )}
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          background: 'rgba(0,0,0,0.5)',
                          borderRadius: 4,
                          padding: '2px 6px',
                          color: '#fff',
                          fontSize: 12,
                        }}
                      >
                        <ExpandOutlined /> 预览
                      </div>
                    </div>
                  }
                  actions={[
                    <Button
                      key="enhance"
                      type="text"
                      size="small"
                      onClick={() => handleEnhance(item.uid)}
                      disabled={item.processing}
                    >
                      {item.processedUrl ? '重新处理' : '处理'}
                    </Button>,
                    <DownloadOutlined
                      key="download"
                      onClick={() => handleSingleDownload(item)}
                    />,
                    <DeleteOutlined
                      key="delete"
                      onClick={() => handleRemove(item.uid)}
                    />,
                  ]}
                >
                  <Card.Meta title={item.name} />
                </Card>
              </List.Item>
            )}
          />
        </Card>
      )}

      <Modal
        open={!!previewImage}
        title={previewImage?.name}
        footer={null}
        onCancel={() => setPreviewImage(null)}
        width="80vw"
        style={{ top: 20 }}
        styles={{ body: { padding: 0, textAlign: 'center' as const } }}
      >
        {previewImage && (
          <div style={{ border: '3px solid #ccc', borderRadius: 4, display: 'inline-block', padding: 8, background: '#f5f5f5' }}>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', display: 'block' }}
            />
          </div>
        )}
      </Modal>
    </Space>
  );
}

// ==================== 主页面 ====================

export default function ToolsPage() {
  return (
    <Card title="图片工具">
      <Tabs
        items={[
          {
            key: 'tools',
            label: '图片工具',
            children: <ImageToolsTab />,
          },
          {
            key: 'enhance',
            label: '高清化',
            children: <ImageEnhanceTab />,
          },
        ]}
      />
    </Card>
  );
}