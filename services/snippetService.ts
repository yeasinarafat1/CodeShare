import { CreateSnippetDTO } from '@/app/types';
import { Snippet } from '@/db/schema';
import { createSnippet as createSnippetAction } from "@/lib/actions/snipets";

export const createSnippet = async (data: CreateSnippetDTO): Promise<Snippet> => {
  // Ensure title isn't empty
  const title = data.title.trim() || 'Untitled Snippet';

  // Call server action to save to database
  const result = await createSnippetAction({
    title,
    language: data.language,
    code: data.code,
    folder_id: data.folderId ?? null,
  });

  if (!result.success) {
    throw new Error(result.error || "Failed to create snippet");
  }

  return result.data;
};
