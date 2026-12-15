// The library root lives in the Codebase tab now. This route stays only so old
// links and bookmarks keep working; it renders nothing.
import { auth } from '@clerk/nextjs/server';
import { permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const SnippetsPage = async () => {
  await auth.protect();
  permanentRedirect('/?tab=codebase');
};

export default SnippetsPage;
