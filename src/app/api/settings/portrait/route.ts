import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { uploadImage } from "@/lib/uploadImage";
import { requireAdmin } from "@/lib/requireAdmin";
import { getPortraitUrl, PORTRAIT_KEY } from "@/lib/portrait.server";

// Public: the about page shows it.
export async function GET() {
  try {
    return NextResponse.json({ imageUrl: await getPortraitUrl() });
  } catch (error) {
    console.error("Error fetching portrait:", error);
    return NextResponse.json(
      { message: "Failed to fetch the portrait" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const formData = await request.formData();
    const image = formData.get("portrait");

    if (!image || !(image instanceof Blob)) {
      return NextResponse.json({ message: "No image provided" }, { status: 400 });
    }

    const imageUrl = await uploadImage(image);

    await db.siteSettings.upsert({
      where: { key: PORTRAIT_KEY },
      update: { value: { url: imageUrl }, updatedAt: new Date() },
      create: { key: PORTRAIT_KEY, value: { url: imageUrl } },
    });

    return NextResponse.json({ imageUrl });
  } catch (error) {
    console.error("Error updating portrait:", error);
    return NextResponse.json(
      { message: "Failed to update the portrait" },
      { status: 500 }
    );
  }
}
