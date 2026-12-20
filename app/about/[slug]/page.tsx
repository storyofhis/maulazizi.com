import { notFound } from "next/navigation";
import { getPostBySlug } from "@/lib/blog-data";
import { BlogPostView } from "@/components/blog/blog-post-view";

export default async function AboutPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post || !post.tags.includes("Retrospective")) notFound();

  return (
    <BlogPostView
      post={post}
      slug={slug}
      backHref="/about"
      backLabel="About"
      moreHref="/about#retro"
      moreLabel="Back to About →"
    />
  );
}
