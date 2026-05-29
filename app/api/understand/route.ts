import { NextRequest, NextResponse } from 'next/server';
import { getMcpClient } from '@/lib/mcp/client';

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB

function isValidUrl(str: string): boolean {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

function getImageSize(base64: string): number {
  const base64Data = base64.replace(/^data:image\/\w+;base64,/, '');
  return (base64Data.length * 3) / 4;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, imageUrl, prompt } = body;

    if (!prompt) {
      return NextResponse.json(
        { error: '缺少 prompt' },
        { status: 400 }
      );
    }

    let imageSource: string;

    if (imageUrl) {
      // 支持 URL 方式
      if (!isValidUrl(imageUrl)) {
        return NextResponse.json(
          { error: '无效的图片 URL' },
          { status: 400 }
        );
      }
      imageSource = imageUrl;
    } else if (imageBase64) {
      // 支持 base64 方式
      if (imageBase64.startsWith('data:')) {
        // 检查图片大小
        const size = getImageSize(imageBase64);
        if (size > MAX_IMAGE_SIZE) {
          return NextResponse.json(
            { error: `图片大小超过限制（最大 ${MAX_IMAGE_SIZE / 1024 / 1024}MB）` },
            { status: 400 }
          );
        }
        imageSource = imageBase64;
      } else {
        // 纯 base64 加上 data URL 前缀
        imageSource = `data:image/png;base64,${imageBase64}`;
      }
    } else {
      return NextResponse.json(
        { error: '缺少图片（请提供 imageBase64 或 imageUrl）' },
        { status: 400 }
      );
    }

    const client = await getMcpClient();

    const result = await client.callTool({
      name: 'understand_image',
      arguments: {
        image_source: imageSource,
        prompt: prompt,
      },
    }) as { content: { type: 'text'; text: string }[] };

    return NextResponse.json({ result: result.content[0].text });
  } catch (error) {
    console.error('MCP 调用失败:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '图片理解失败' },
      { status: 500 }
    );
  }
}
