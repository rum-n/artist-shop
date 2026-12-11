import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/requireAdmin';

type AboutContent = { en: string; bg: string };

/**
 * Stored as { content: { en, bg } }. Rows saved before the page was bilingual
 * hold a single string — in `content` or as the bare value — which stands in
 * for both languages until the artist saves each one separately.
 */
function parseAboutContent(value: unknown): AboutContent {
  const content =
    typeof value === 'string'
      ? value
      : (value as { content?: unknown } | null)?.content;

  if (typeof content === 'string') {
    return { en: content, bg: content };
  }

  const localized = (content ?? {}) as Partial<AboutContent>;
  return {
    en: typeof localized.en === 'string' ? localized.en : '',
    bg: typeof localized.bg === 'string' ? localized.bg : '',
  };
}

// GET endpoint to retrieve the current about me content
export async function GET() {
  try {
    const aboutMeSetting = await db.siteSettings.findUnique({
      where: { key: 'aboutMe' },
    });

    return NextResponse.json({
      content: parseAboutContent(aboutMeSetting?.value),
    });
  } catch (error) {
    console.error('Error fetching about me content:', error);
    return NextResponse.json(
      { message: 'An error occurred while fetching the about me content' },
      { status: 500 }
    );
  }
}

// POST endpoint to update the about me content
export async function POST(request: NextRequest) {
  try {
    // Check authentication
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const body = await request.json();
    const raw = body.content as Partial<AboutContent> | undefined;

    if (
      !raw ||
      typeof raw !== 'object' ||
      typeof raw.en !== 'string' ||
      typeof raw.bg !== 'string'
    ) {
      return NextResponse.json(
        { message: 'Content is required in both languages' },
        { status: 400 }
      );
    }

    const content: AboutContent = { en: raw.en, bg: raw.bg };

    await db.siteSettings.upsert({
      where: { key: 'aboutMe' },
      update: {
        value: { content },
        updatedAt: new Date(),
      },
      create: {
        key: 'aboutMe',
        value: { content },
      },
    });

    return NextResponse.json(
      { message: 'About me content updated successfully', content },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error updating about me content:', error);
    return NextResponse.json(
      { message: 'An error occurred while updating the about me content' },
      { status: 500 }
    );
  }
}
