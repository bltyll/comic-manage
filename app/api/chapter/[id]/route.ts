import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const chapter = await db.chapter.findUnique({
      where: { id: params.id },
      include: {
        manga: true,
        panels: {
          orderBy: { pageNum: 'asc' },
        },
      },
    });

    if (!chapter) {
      return NextResponse.json({ error: '章节不存在' }, { status: 404 });
    }

    console.log(`[GET Chapter] id=${params.id}, totalImages=${chapter.totalImages}, processed=${chapter.processed}, status=${chapter.status}, panels=${chapter.panels.length}`);

    return NextResponse.json(chapter);
  } catch (error) {
    console.error('获取章节详情失败:', error);
    return NextResponse.json({ error: '获取失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await db.chapter.delete({
      where: { id: params.id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除章节失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const { status, processed, rollingSummary, recentEvents } = body;

    const updateData: Record<string, unknown> = {};
    if (status !== undefined) updateData.status = status;
    if (processed !== undefined) updateData.processed = processed;
    if (rollingSummary !== undefined) updateData.rollingSummary = rollingSummary;
    if (recentEvents !== undefined) updateData.recentEvents = JSON.stringify(recentEvents);

    const chapter = await db.chapter.update({
      where: { id: params.id },
      data: updateData,
    });

    return NextResponse.json(chapter);
  } catch (error) {
    console.error('更新章节失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}
