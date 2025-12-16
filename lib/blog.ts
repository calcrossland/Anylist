import fs from 'fs';
import path from 'path';

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  date: string;
  lastUpdated?: string;
  author?: string;
  content: string;
}

const blogDirectory = path.join(process.cwd(), 'blog');

function parseFrontmatter(fileContent: string): { data: Record<string, string>; content: string } {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
  const match = fileContent.match(frontmatterRegex);

  if (!match) {
    return { data: {}, content: fileContent };
  }

  const frontmatterLines = match[1].split('\n');
  const data: Record<string, string> = {};

  for (const line of frontmatterLines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex !== -1) {
      const key = line.slice(0, colonIndex).trim();
      let value = line.slice(colonIndex + 1).trim();
      // Remove quotes if present
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      data[key] = value;
    }
  }

  return { data, content: match[2] };
}

export function getAllPosts(): BlogPost[] {
  const fileNames = fs.readdirSync(blogDirectory);
  const posts: BlogPost[] = [];

  for (const fileName of fileNames) {
    if (!fileName.endsWith('.md')) continue;

    const fullPath = path.join(blogDirectory, fileName);
    const fileContent = fs.readFileSync(fullPath, 'utf8');
    const { data, content } = parseFrontmatter(fileContent);

    posts.push({
      slug: data.slug || fileName.replace(/\.md$/, ''),
      title: data.title || 'Untitled',
      description: data.description || '',
      date: data.date || '',
      lastUpdated: data.lastUpdated,
      author: data.author,
      content,
    });
  }

  // Sort by date (newest first)
  return posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function getPostBySlug(slug: string): BlogPost | null {
  const posts = getAllPosts();
  return posts.find(post => post.slug === slug) || null;
}

export function getAllSlugs(): string[] {
  return getAllPosts().map(post => post.slug);
}

// Simple markdown to HTML converter for basic formatting
export function markdownToHtml(markdown: string): string {
  let html = markdown;

  // Convert headers
  html = html.replace(/^### (.+)$/gm, '<h3 class="text-xl font-semibold text-white mt-8 mb-4">$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2 class="text-2xl font-semibold text-white mt-10 mb-4">$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h2 class="text-3xl font-semibold text-white mt-10 mb-6">$1</h2>');

  // Convert bold and italic
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-white">$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Convert inline code
  html = html.replace(/`([^`]+)`/g, '<code class="bg-white/10 px-1.5 py-0.5 rounded text-sm font-mono">$1</code>');

  // Convert links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="text-[#1ed75f] hover:text-[#1bc954] underline transition-colors">$1</a>');

  // Convert horizontal rules
  html = html.replace(/^---$/gm, '<hr class="border-white/10 my-8" />');

  // Convert unordered lists
  html = html.replace(/^- (.+)$/gm, '<li class="ml-4 text-white/70">$1</li>');
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, '<ul class="list-disc list-inside space-y-2 my-4">$&</ul>');

  // Convert numbered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li class="ml-4 text-white/70">$1</li>');

  // Convert tables
  html = html.replace(/\|(.+)\|/g, (match) => {
    const cells = match.split('|').filter(cell => cell.trim());
    if (cells.every(cell => cell.trim().match(/^-+$/))) {
      return ''; // Skip separator rows
    }
    const isHeader = cells.some(cell => cell.includes('---'));
    if (isHeader) return '';
    const tag = 'td';
    const cellsHtml = cells.map(cell => `<${tag} class="px-4 py-2 border border-white/10">${cell.trim()}</${tag}>`).join('');
    return `<tr>${cellsHtml}</tr>`;
  });

  // Wrap tables
  html = html.replace(/(<tr>.*<\/tr>\n?)+/g, '<table class="w-full border-collapse my-6">$&</table>');

  // Convert paragraphs (lines that aren't already HTML)
  const lines = html.split('\n');
  const processedLines: string[] = [];
  let inParagraph = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines
    if (!line) {
      if (inParagraph) {
        processedLines.push('</p>');
        inParagraph = false;
      }
      continue;
    }

    // Skip lines that are already HTML elements
    if (line.startsWith('<')) {
      if (inParagraph) {
        processedLines.push('</p>');
        inParagraph = false;
      }
      processedLines.push(line);
      continue;
    }

    // Start a new paragraph if not in one
    if (!inParagraph) {
      processedLines.push('<p class="text-white/70 leading-relaxed my-4">');
      inParagraph = true;
    }

    processedLines.push(line);
  }

  if (inParagraph) {
    processedLines.push('</p>');
  }

  return processedLines.join('\n');
}
