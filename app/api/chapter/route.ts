import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const mangaId = searchParams.get('mangaId');

    if (mangaId) {
      const chapters = await db.chapter.findMany({
        where: { mangaId },
        orderBy: { chapterNum: 'asc' },
      });
      return NextResponse.json(chapters);
    }

    const chapters = await db.chapter.findMany({
      orderBy: { createdAt: 'desc' },
      include: { manga: true },
    });
    return NextResponse.json(chapters);
  } catch (error) {
    console.error('获取章节列表失败:', error);
    return NextResponse.json({ error: '获取失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { mangaId, chapterNum, totalImages } = body;

    // 转换为数字类型
    const chapterNumInt = parseInt(chapterNum, 10);
    const totalImagesInt = parseInt(totalImages, 10);

    if (!mangaId || isNaN(chapterNumInt) || isNaN(totalImagesInt)) {
      return NextResponse.json(
        { error: '缺少必要参数: mangaId, chapterNum, totalImages' },
        { status: 400 }
      );
    }

    // 获取前一章的剧情摘要
    const previousChapter = await db.chapter.findFirst({
      where: { mangaId, chapterNum: chapterNumInt - 1 },
      orderBy: { chapterNum: 'desc' },
    });

    const initialRollingSummary = previousChapter?.rollingSummary || '故事起始阶段';

    const chapter = await db.chapter.create({
      data: {
        mangaId,
        chapterNum: chapterNumInt,
        totalImages: totalImagesInt,
        status: 'pending',
        rollingSummary: initialRollingSummary,
      },
    });

    return NextResponse.json(chapter, { status: 201 });
  } catch (error) {
    console.error('创建章节失败:', error);
    return NextResponse.json({ error: '创建失败' }, { status: 500 });
  }
}
