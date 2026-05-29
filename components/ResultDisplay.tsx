'use client';

interface ResultDisplayProps {
  result: string;
}

export default function ResultDisplay({ result }: ResultDisplayProps) {
  if (!result) return null;

  return (
    <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
      <h3 className="text-sm font-medium text-gray-700 mb-2">理解结果</h3>
      <p className="text-gray-800 whitespace-pre-wrap">{result}</p>
    </div>
  );
}
