import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPostBySlug, getAllSlugs, markdownToHtml } from '../../../lib/blog';
import BlogNavbar from '../BlogNavbar';
import AnimatedBackground from '../../../components/AnimatedBackground';
import type { Metadata } from 'next';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const slugs = getAllSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    return {
      title: 'Post Not Found - MakeList',
    };
  }

  return {
    title: `${post.title} - MakeList`,
    description: post.description,
  };
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const contentHtml = markdownToHtml(post.content);

  return (
    <div className="min-h-screen bg-[#0c0c0c] flex flex-col items-center p-4 md:p-6 relative overflow-hidden">
      <AnimatedBackground />

      <BlogNavbar />

      {/* Main content */}
      <main className="flex-1 w-full max-w-3xl py-8 md:py-12 relative z-10">
        <div className="backdrop-blur-xl bg-white/5 rounded-[20px] border border-white/30 p-6 md:p-8">
          <Link
            href="/blog"
            className="text-white/50 hover:text-white/70 transition-colors text-sm mb-8 inline-block"
          >
            &larr; All articles
          </Link>

          <article>
            <header className="mb-8 pb-6 border-b border-white/10">
              <h1 className="text-white text-2xl md:text-3xl font-semibold mb-3">
                {post.title}
              </h1>
              <p className="text-white/60 text-base mb-4">
                {post.description}
              </p>
              <div className="flex items-center gap-3 text-white/40 text-sm">
                <time>{formatDate(post.date)}</time>
                {post.author && (
                  <>
                    <span>·</span>
                    <span>{post.author}</span>
                  </>
                )}
              </div>
            </header>

            <div
              className="prose prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />
          </article>

          <div className="mt-12 pt-8 border-t border-white/10">
            <Link
              href="/blog"
              className="text-[#1ed75f] hover:text-[#1bc954] transition-colors text-sm"
            >
              &larr; Back to all articles
            </Link>
          </div>
        </div>
      </main>

      {/* Footer - hidden on mobile */}
      <footer className="hidden md:flex items-center justify-center gap-5 w-full pt-10 text-white/50 text-xs font-light relative z-10">
        <a href="/blog" className="hover:text-white transition-colors">
          Blog
        </a>
        <a href="/feedback" className="hover:text-white transition-colors">
          Feedback
        </a>
        <a href="/privacy" className="hover:text-white transition-colors">
          Privacy Policy
        </a>
        <a href="/terms" className="hover:text-white transition-colors">
          Terms &amp; Conditions
        </a>
      </footer>
    </div>
  );
}
