import { guardAdminPage } from '@/lib/admin-guard';
import { NewsEditor } from '@/components/admin/NewsEditor';

export const metadata = { title: 'Новая новость' };

export default async function AdminNewsNewPage() {
  await guardAdminPage('news.manage');
  return (
    <NewsEditor
      initial={{
        title: '', category: 'news', excerpt: '', body: '', imageUrl: '', linkUrl: '', linkLabel: '',
        isPublished: true, publishedAt: new Date().toISOString(),
      }}
    />
  );
}
