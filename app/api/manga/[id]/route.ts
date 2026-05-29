import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const manga = await db.manga.findUnique({
      where: { id: params.id },
      include: {
        chapters: {
          orderBy: { chapterNum: 'asc' },
          include: {
            panels: {
              orderBy: { pageNum: 'asc' },
            },
          },
        },
        characters: true,
      },
    });

    if (!manga) {
      return NextResponse.json({ error: '漫画不存在' }, { status: 404 });
    }

    return NextResponse.json(manga);
  } catch (error) {
    console.error('获取漫画详情失败:', error);
    return NextResponse.json({ error: '获取失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await db.manga.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除漫画失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}
