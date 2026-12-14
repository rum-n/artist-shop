import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { areImagesValid, normalizeImages } from '@/lib/imageUrl';
import { requireAdmin } from '@/lib/requireAdmin';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const url = new URL(request.url);
  const pathParts = url.pathname.split('/');
  const slugFromPath = pathParts[pathParts.length - 1];

  const slug = (await params).slug || slugFromPath;

  if (!slug) {
    return NextResponse.json({ message: 'Artwork slug is required' }, { status: 400 });
  }

  try {
    // First try to find by slug
    const include = {
      series: { select: { id: true, name: true, slug: true } },
    };

    let artwork = await db.artwork.findUnique({
      where: { slug },
      include,
    });

    // If not found by slug, check if the provided value is an ID (MongoDB ObjectID)
    if (!artwork && /^[0-9a-fA-F]{24}$/.test(slug)) {
      artwork = await db.artwork.findUnique({
        where: { id: slug },
        include,
      });
    }

    if (!artwork) {
      return NextResponse.json({ message: 'Artwork not found' }, { status: 404 });
    }

    // `description` is stored as a JSON string of { en, bg }. The list endpoint
    // parses it before returning; this one has to do the same, otherwise the
    // client gets a string and every per-locale lookup on it is undefined.
    let description;
    try {
      description = JSON.parse(artwork.description);
    } catch {
      description = { en: artwork.description, bg: '' };
    }

    return NextResponse.json({
      artwork: {
        ...artwork,
        description,
        images: normalizeImages(artwork.images, artwork.title),
      },
    });
  } catch (error) {
    console.error('Error fetching artwork:', error);
    return NextResponse.json(
      { message: 'Error fetching artwork', details: String(error) },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const body = await request.json();
    const artworkId = (await params).slug;

    // A price of 0 is valid (works shown in the gallery but not priced), so
    // numbers are checked for being numbers rather than for being truthy —
    // the same rule the create route applies.
    const price = Number(body.price);
    const year = Number(body.year);

    // Validate required fields
    if (
      !body.title ||
      !body.slug ||
      !body.medium ||
      body.price === '' ||
      body.price == null ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(year)
    ) {
      return NextResponse.json(
        { message: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Reject any image that isn't a real uploaded URL so broken references
    // (e.g. legacy "[object File]" paths) can never be persisted.
    if (body.images !== undefined && !areImagesValid(body.images)) {
      return NextResponse.json(
        { message: 'One or more images have an invalid URL' },
        { status: 400 }
      );
    }

    // Check if artwork exists
    const existingArtwork = await db.artwork.findUnique({
      where: { id: artworkId },
    });

    if (!existingArtwork) {
      return NextResponse.json({ message: 'Artwork not found' }, { status: 404 });
    }

    // Check if slug is unique (excluding the current artwork)
    if (body.slug !== existingArtwork.slug) {
      const slugExists = await db.artwork.findFirst({
        where: {
          slug: body.slug,
          id: { not: artworkId },
        },
      });

      if (slugExists) {
        return NextResponse.json(
          { message: 'Slug must be unique' },
          { status: 400 }
        );
      }
    }

    // Update artwork
    const updatedArtwork = await db.artwork.update({
      where: { id: artworkId },
      data: {
        title: body.title,
        slug: body.slug,
        description:
          typeof body.description === 'string'
            ? body.description
            : JSON.stringify(body.description),
        price,
        medium: body.medium,
        year,
        dimensions: body.dimensions,
        inStock: body.inStock,
        featured: body.featured,
        images: body.images,
        seriesId: body.seriesId ? body.seriesId : null,
      },
    });

    return NextResponse.json({ artwork: updatedArtwork });
  } catch (error) {
    console.error('Error updating artwork:', error);
    return NextResponse.json(
      { message: 'Error updating artwork' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const artworkId = (await params).slug;

    // Check if artwork exists
    const existingArtwork = await db.artwork.findUnique({
      where: { id: artworkId },
    });

    if (!existingArtwork) {
      return NextResponse.json({ message: 'Artwork not found' }, { status: 404 });
    }

    // Check if artwork has orders - prevent deletion if it does
    const ordersWithArtwork = await db.order.findMany({
      where: {
        items: {
          some: {
            artworkId: artworkId,
          },
        },
      },
    });

    if (ordersWithArtwork.length > 0) {
      return NextResponse.json(
        { message: 'Cannot delete artwork with associated orders' },
        { status: 400 }
      );
    }

    // Delete artwork
    await db.artwork.delete({
      where: { id: artworkId },
    });

    return NextResponse.json({ message: 'Artwork deleted successfully' });
  } catch (error) {
    console.error('Error deleting artwork:', error);
    return NextResponse.json(
      { message: 'Error deleting artwork' },
      { status: 500 }
    );
  }
}