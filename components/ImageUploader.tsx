'use client';

import { useState, useRef } from 'react';

interface ImageUploaderProps {
  onImageSelect: (base64: string) => void;
}

const MAX_SIZE = 5 * 1024 * 1024; // 5MB 压缩阈值
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1920;

async function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');

        let { width, height } = img;

        // 计算缩放比例
        if (width > MAX_WIDTH || height > MAX_HEIGHT) {
          const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('无法获取画布上下文'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // 转换为 base64，使用较低质量以减小大小
        const quality = file.size > MAX_SIZE ? 0.7 : 0.85;
        const base64 = canvas.toDataURL('image/jpeg', quality);
        resolve(base64);
      };
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

export default function ImageUploader({ onImageSelect }: ImageUploaderProps) {
  const [preview, setPreview] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const base64 = await compressImage(file);
      setPreview(base64);
      onImageSelect(base64);
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">上传图片</label>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        disabled={loading}
        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
      />
      {loading && <p className="text-sm text-gray-500">图片处理中...</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}
      {preview && (
        <img src={preview} alt="预览" className="mt-4 max-w-md rounded-lg shadow" />
      )}
    </div>
  );
}
