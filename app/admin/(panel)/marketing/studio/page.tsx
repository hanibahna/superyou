import { requireAdmin } from "@/lib/admin-auth";
import { PostStudio } from "@/components/admin/PostStudio";

export default async function PostStudioPage() {
  await requireAdmin("marketing");
  return (
    <div>
      <h1 className="text-2xl font-semibold">Post studio</h1>
      <p className="text-sm text-muted">Instagram and Facebook posts and stories from any text and pictures, single or several pages. Type the words and add pictures: every page is drawn in the SuperYou design automatically. Save, check the preview, then publish. Edit and update a post at any time.</p>
      <PostStudio />
    </div>
  );
}
