import { NextRequest, NextResponse } from 'next/server';

const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY || '';
const MINIMAX_API_HOST = process.env.MINIMAX_API_HOST || 'https://api.minimaxi.com';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64 } = body;

    console.log('[Enhance] Received request, imageBase64 length:', imageBase64?.length);

    if (!imageBase64) {
      return NextResponse.json({ error: '缺少图片数据' }, { status: 400 });
    }

    const requestBody = {
      model: 'image-01',
      prompt: '保留原图细节，高清放大，线条清晰，画面干净',
      subject_reference: [
        {
          type: 'character',
          image_file: imageBase64.startsWith('data:') ? imageBase64 : `data:image/png;base64,${imageBase64}`,
        },
      ],
      width: 1280,
      height: 1280,
      n: 1,
      aigc_watermark: false,
      prompt_optimizer: true,
      response_format: 'base64',
    };

    const logBody = {
      ...requestBody,
      subject_reference: requestBody.subject_reference?.map((s: { type: string; image_file: string }) => ({
        ...s,
        image_file: s.image_file.substring(0, 50) + '...[truncated ' + s.image_file.length + ' chars]',
      })),
    };
    console.log('[Enhance] Sending request body:', JSON.stringify(logBody, null, 2));

    let res;
    try {
      res = await fetch(`${MINIMAX_API_HOST}/v1/image_generation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${MINIMAX_API_KEY}`,
        },
        body: JSON.stringify(requestBody),
      });
    } catch (fetchError) {
      console.error('[Enhance] Fetch error:', fetchError);
      throw fetchError;
    }

    const text = await res.text();
    console.log('[Enhance] API response status:', res.status);
    console.log('[Enhance] API response body length:', text.length);

    if (!res.ok) {
      return NextResponse.json({ error: `API错误: ${text}` }, { status: 500 });
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: '返回数据解析失败' }, { status: 500 });
    }

    const enhancedImage = data.data?.image_base64?.[0];

    if (!enhancedImage) {
      return NextResponse.json({ error: `处理失败: ${JSON.stringify(data)}` }, { status: 500 });
    }

    return NextResponse.json({ image: enhancedImage });
  } catch (error) {
    console.error('[Enhance] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '处理失败' },
      { status: 500 }
    );
  }
}