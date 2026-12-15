// A folder is a node in the Codebase tab's tree now, not a page of its own.
// Old links land on the tree instead of a 404.
import { auth } from '@clerk/nextjs/server';
import { permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const FolderPage = async () => {
  await auth.protect();
  permanentRedirect('/?tab=codebase');
};

export default FolderPage;
