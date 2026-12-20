import { notFound } from "next/navigation";
import { getPostBySlug } from "@/lib/blog-data";
import { BlogPostView } from "@/components/blog/blog-post-view";

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) notFound();

  return (
    <BlogPostView
      post={post}
      slug={slug}
      backHref="/blog"
      backLabel="Writing"
      moreHref="/blog"
      moreLabel="More writing →"
    />
  );
}
