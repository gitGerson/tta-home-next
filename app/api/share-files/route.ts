import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import {
  createShareFileFieldsSchema,
  updateShareFileFieldsSchema,
} from "@/modules/share-files/schemas/share-file.schema";
import {
  deleteShareFileQuietly,
  validateAndSaveShareFile,
  type StoredShareFile,
} from "@/modules/share-files/services/share-file-storage";
import { shareFileService } from "@/modules/share-files/services/share-file.service";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const canManage = await hasPermission(
    session.userId,
    PERMISSIONS.SHARE_FILES_MANAGE
  );
  if (!canManage) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let savedFile: StoredShareFile | null = null;
  try {
    const formData = await req.formData();
    const parsed = createShareFileFieldsSchema.safeParse({
      name: formData.get("name"),
      slug: formData.get("slug"),
      isActive: formData.get("isActive") === "true",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid data." },
        { status: 400 }
      );
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
      return NextResponse.json(
        { error: "Please select a file to upload." },
        { status: 400 }
      );
    }

    savedFile = await validateAndSaveShareFile(fileEntry);
    const created = await shareFileService.create(
      parsed.data,
      savedFile,
      session.userId
    );
    revalidatePath("/share-files");
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    if (savedFile) await deleteShareFileQuietly(savedFile.storageKey);
    const message = err instanceof Error ? err.message : "Failed to upload file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const canManage = await hasPermission(
    session.userId,
    PERMISSIONS.SHARE_FILES_MANAGE
  );
  if (!canManage) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let savedFile: StoredShareFile | null = null;
  try {
    const formData = await req.formData();
    const parsed = updateShareFileFieldsSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      slug: formData.get("slug"),
      isActive: formData.get("isActive") === "true",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid data." },
        { status: 400 }
      );
    }

    const fileEntry = formData.get("file");
    if (fileEntry instanceof File && fileEntry.size > 0) {
      savedFile = await validateAndSaveShareFile(fileEntry);
    }

    const canReadAll = await hasPermission(
      session.userId,
      PERMISSIONS.SHARE_FILES_READ_ALL
    );

    const updated = await shareFileService.update(
      parsed.data.id,
      {
        name: parsed.data.name,
        slug: parsed.data.slug,
        isActive: parsed.data.isActive,
      },
      savedFile,
      session.userId,
      canReadAll
    );
    revalidatePath("/share-files");
    return NextResponse.json({ item: updated }, { status: 200 });
  } catch (err) {
    if (savedFile) await deleteShareFileQuietly(savedFile.storageKey);
    const message = err instanceof Error ? err.message : "Failed to update file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
