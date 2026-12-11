import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/requireAdmin';

/** First of "slug-copy", "slug-copy-2", … that no artwork uses yet. */
async function freeCopySlug(slug: string) {
  const base = `${slug.replace(/-copy(-\d+)?$/, '')}-copy`;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const taken = await db.artwork.findUnique({ where: { slug: candidate } });
    if (!taken) return candidate;
  }
}

/**
 * Copies an artwork so a new piece can start from an existing one's details.
 * The copy is listed as available and never featured, since it stands for a
 * piece that has not been sold or promoted yet; the artist then edits it.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const artworkId = (await params).slug;
    if (!/^[0-9a-fA-F]{24}$/.test(artworkId)) {
      return NextResponse.json({ message: 'Invalid artwork id' }, { status: 400 });
    }

    const original = await db.artwork.findUnique({ where: { id: artworkId } });
    if (!original) {
      return NextResponse.json({ message: 'Artwork not found' }, { status: 404 });
    }

    const artwork = await db.artwork.create({
      data: {
        title: `${original.title} (copy)`,
        slug: await freeCopySlug(original.slug),
        description: original.description,
        price: original.price,
        medium: original.medium,
        year: original.year,
        dimensions: (original.dimensions ?? {}) as Prisma.InputJsonValue,
        // Stored image entries are objects, never null.
        images: original.images as Prisma.InputJsonValue[],
        inStock: true,
        featured: false,
        seriesId: original.seriesId,
      },
    });

    return NextResponse.json({ artwork }, { status: 201 });
  } catch (error) {
    console.error('Error duplicating artwork:', error);
    return NextResponse.json(
      { message: 'Error duplicating artwork' },
      { status: 500 }
    );
  }
}
