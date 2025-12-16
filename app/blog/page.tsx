import Link from 'next/link';
import { getAllPosts } from '../../lib/blog';
import BlogNavbar from './BlogNavbar';
import AnimatedBackground from '../../components/AnimatedBackground';

export const metadata = {
  title: 'Blog - MakeList',
  description: 'Articles about music discovery, DJ mixes, and tracklist extraction',
};

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function BlogPage() {
  const posts = getAllPosts();

  return (
    <div className="min-h-screen bg-[#0c0c0c] flex flex-col items-center p-4 md:p-6 relative overflow-hidden">
      <AnimatedBackground />

      <BlogNavbar />

      {/* Main content */}
      <main className="flex-1 flex flex-col w-full max-w-3xl relative z-10 mt-8 md:mt-12">
        <h1 className="text-white text-3xl md:text-4xl font-normal mb-2">Blog</h1>
        <p className="text-white/50 text-base mb-8">
          Articles about music discovery, tracklists, and building MakeList.
        </p>

        <div className="space-y-4">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="block group"
            >
              <article className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-xl p-5 transition-all duration-200">
                <div className="flex flex-col gap-2">
                  <h2 className="text-white text-lg font-medium group-hover:text-[#1ed75f] transition-colors">
                    {post.title}
                  </h2>
                  <p className="text-white/60 text-sm line-clamp-2">
                    {post.description}
                  </p>
                  <time className="text-white/40 text-xs mt-1">
                    {formatDate(post.date)}
                  </time>
                </div>
              </article>
            </Link>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-white/10">
          <Link
            href="/"
            className="text-[#1ed75f] hover:text-[#1bc954] transition-colors text-sm"
          >
            &larr; Back to home
          </Link>
        </div>
      </main>

      {/* Footer - hidden on mobile */}
      <footer className="hidden md:flex items-center justify-center gap-5 w-full pt-10 text-white/50 text-xs font-light relative z-10">
        <span className="text-white/30">Blog</span>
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
