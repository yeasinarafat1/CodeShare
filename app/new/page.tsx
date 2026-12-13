// app/new/page.tsx (Server Component)
import React from 'react';
import SnippetEditor from '@/components/SnippetEditor';

const NewSnippetPage = () => {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <SnippetEditor />
    </div>
  );
};

export default NewSnippetPage;
