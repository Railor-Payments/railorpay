import ReactMarkdown from "react-markdown";
import { CopyButton } from "@/components/desk/parts";

/**
 * Validates if a code block contains executable code or commands
 * Returns true if valid, false if it should be rendered as normal text
 */
function isValidCodeBlock(code: string): boolean {
  const trimmed = code.trim();
  
  // Empty or whitespace-only blocks are invalid
  if (!trimmed) return false;
  
  // Single word (likely a package name) - invalid unless it's a short command
  if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length < 20) {
    const validShortCommands = ['npm', 'pip', 'yarn', 'pnpm', 'bun'];
    if (!validShortCommands.includes(trimmed.toLowerCase())) {
      return false;
    }
  }
  
  // Check for executable indicators
  const hasExecutableIndicators = 
    trimmed.includes('npm ') ||
    trimmed.includes('yarn ') ||
    trimmed.includes('pip ') ||
    trimmed.includes('pnpm ') ||
    trimmed.includes('bun ') ||
    trimmed.includes('import ') ||
    trimmed.includes('from ') ||
    trimmed.includes('const ') ||
    trimmed.includes('let ') ||
    trimmed.includes('var ') ||
    trimmed.includes('function ') ||
    trimmed.includes('def ') ||
    trimmed.includes('class ') ||
    trimmed.includes('{') ||
    trimmed.includes('}') ||
    trimmed.includes(';') ||
    trimmed.includes('=') ||
    trimmed.includes('()') ||
    trimmed.includes('=>') ||
    trimmed.includes('async ') ||
    trimmed.includes('await ') ||
    trimmed.includes('return ') ||
    trimmed.includes('export ') ||
    trimmed.includes('require(') ||
    trimmed.includes('curl ') ||
    trimmed.includes('wget ') ||
    trimmed.includes('git ') ||
    trimmed.includes('echo ') ||
    trimmed.includes('$') ||
    trimmed.includes('#!') ||
    /^[a-z]+:\/\//i.test(trimmed); // URLs
  
  // Check for plain English sentences
  const proseIndicators = [
    /\b(to|the|and|or|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|should|could|may|might|can|must)\b/i,
    /\b(install|use|run|execute|type|enter|copy|paste)\s+(the|a|an)\s+/i,
    /^[A-Z][a-z]+\s+[a-z]+\s+[a-z]+/
  ];
  
  const hasProseIndicators = proseIndicators.some(pattern => pattern.test(trimmed));
  
  // If it has executable indicators, it's valid
  if (hasExecutableIndicators) return true;
  
  // If it looks like prose, it's invalid
  if (hasProseIndicators && !hasExecutableIndicators) return false;
  
  // If it's a single line with no executable indicators, likely invalid
  if (!trimmed.includes('\n') && trimmed.length < 50 && !hasExecutableIndicators) {
    return false;
  }
  
  // Default: if we can't determine, assume valid
  return true;
}

/**
 * Sanitizes markdown response by fixing invalid code blocks
 * Converts code blocks containing non-executable content to normal text or inline code
 * 
 * CRITICAL: Code blocks must be copy-paste safe and executable.
 * Never render single tokens (like "railorpay") as code blocks.
 */
function sanitizeCodeBlocks(text: string): string {
  // Match code blocks with more flexible regex:
  // - ```language\ncontent\n```
  // - ```language\ncontent``` (no closing newline)
  // - ```\ncontent\n``` (no language)
  // - ```content\n``` (no language, no opening newline)
  const codeBlockRegex = /```(\w+)?\s*\n?([\s\S]*?)```/g;
  
  let sanitized = text;
  const matches: Array<{ full: string; language: string; content: string; index: number }> = [];
  
  // Collect all matches first
  let match;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    matches.push({
      full: match[0],
      language: match[1] || '',
      content: match[2],
      index: match.index
    });
  }
  
  // Process matches in reverse order to preserve string indices
  for (let i = matches.length - 1; i >= 0; i--) {
    const { full, content } = matches[i];
    
    if (!isValidCodeBlock(content)) {
      const trimmed = content.trim();
      
      // If it's a single word/token (package name), convert to inline code
      if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length > 0) {
        // Single token - convert to inline code
        sanitized = sanitized.substring(0, matches[i].index) + 
                   `\`${trimmed}\`` + 
                   sanitized.substring(matches[i].index + full.length);
      } else {
        // Multi-word but invalid - convert to plain text
        sanitized = sanitized.substring(0, matches[i].index) + 
                   trimmed + 
                   sanitized.substring(matches[i].index + full.length);
      }
    }
  }
  
  return sanitized;
}

const shell = ["npm", "pip", "yarn", "pnpm", "bun"];

/** An assistant answer in Markdown. Code blocks can be copied; lone words never become blocks. */
export function Answer({ children }: { children: string }) {
  return <ReactMarkdown components={{
    pre: ({ children: inner }) => <>{inner}</>,
    code: ({ node, className, children: inner, ...props }) => {
      const code = String(inner).replace(/\n$/, ""), word = code.trim();
      const block = /language-/.test(className ?? "") || code.includes("\n") || String(inner).endsWith("\n");
      const single = !/\s/.test(word) && word.length < 50 && !shell.includes(word.toLowerCase());
      if (!block || single) return <code {...props}>{word}</code>;
      const prompt = className?.includes("language-prompt") || code.includes("COPY INTO CURSOR");
      const text = prompt ? code.replace(/^COPY INTO CURSOR:\s*/i, "").trim() : code;
      return <span className="ask-code"><span><i>{prompt ? "Prompt for your editor" : className?.replace(/.*language-/, "") || "Code"}</i><CopyButton text={text} label={prompt ? "Copy prompt" : "Copy code"} size="icon" variant="ghost"/></span><code>{text}</code></span>;
    },
  }}>{sanitizeCodeBlocks(children)}</ReactMarkdown>;
}
