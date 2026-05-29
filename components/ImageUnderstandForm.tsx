'use client';

import { useState } from 'react';
import ImageUploader from './ImageUploader';
import ResultDisplay from './ResultDisplay';

export default function ImageUnderstandForm() {
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [prompt, setPrompt] = useState<string>('');
  const [result, setResult] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [inputMode, setInputMode] = useState<'upload' | 'url'>('upload');

  const handleSubmit = async () => {
    if (!prompt) {
      setError('请输入 prompt');
      return;
    }

    if (inputMode === 'url' && !imageUrl) {
      setError('请输入图片 URL');
      return;
    }

    if (inputMode === 'upload' && !imageBase64) {
      setError('请上传图片');
      return;
    }

    setLoading(true);
    setError('');
    setResult('');

    try {
      const payload = inputMode === 'url'
        ? { imageUrl, prompt }
        : { imageBase64, prompt };

      const response = await fetch('/api/understand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '请求失败');
      }

      setResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '未知错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Prompt</label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="请输入你想要了解图片的问题..."
          rows={4}
          className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      <div className="space-y-2">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setInputMode('upload')}
            className={`px-4 py-2 text-sm rounded-lg ${
              inputMode === 'upload'
                ? 'bg-blue-100 text-blue-700 border border-blue-300'
                : 'bg-gray-100 text-gray-700 border border-gray-300'
            }`}
          >
            上传图片
          </button>
          <button
            type="button"
            onClick={() => setInputMode('url')}
            className={`px-4 py-2 text-sm rounded-lg ${
              inputMode === 'url'
                ? 'bg-blue-100 text-blue-700 border border-blue-300'
                : 'bg-gray-100 text-gray-700 border border-gray-300'
            }`}
          >
            图片 URL
          </button>
        </div>

        {inputMode === 'upload' ? (
          <ImageUploader onImageSelect={setImageBase64} />
        ) : (
          <div>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="请输入图片 URL，例如 https://example.com/image.jpg"
              className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="text-red-500 text-sm">{error}</div>
      )}

      <button
        onClick={handleSubmit}
        disabled={loading || (!imageBase64 && !imageUrl) || !prompt}
        className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? '处理中...' : '理解图片'}
      </button>

      <ResultDisplay result={result} />
    </div>
  );
}
