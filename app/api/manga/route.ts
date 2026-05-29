import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    const mangas = await db.manga.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        chapters: {
          orderBy: { chapterNum: 'asc' },
        },
        _count: {
          select: { characters: true },
        },
      },
    });
    return NextResponse.json(mangas);
  } catch (error) {
    console.error('获取漫画列表失败:', error);
    return NextResponse.json({ error: '获取失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, author, summary, genre } = body;

    if (!title) {
      return NextResponse.json({ error: '缺少标题' }, { status: 400 });
    }

    // genre 可以是数组（多选）或字符串，存储时转为 JSON 字符串
    const genreValue = Array.isArray(genre) ? JSON.stringify(genre) : genre;

    const manga = await db.manga.create({
      data: { title, author, summary, genre: genreValue },
    });

    return NextResponse.json(manga, { status: 201 });
  } catch (error) {
    console.error('创建漫画失败:', error);
    return NextResponse.json({ error: '创建失败' }, { status: 500 });
  }
}
