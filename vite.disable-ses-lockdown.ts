/**
 * Vite Plugin: Disable SES/Lockdown
 * 
 * Hard-blocks SES/Endo lockdown at the resolver level by redirecting
 * all SES/lockdown imports to a no-op stub module.
 * 
 * This prevents SES from executing and breaking React.createContext.
 */

import type { Plugin } from "vite";
import path from "path";
import { fileURLToPath } from "url";

// Get the path to the empty shim (ESM compatible)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SES_EMPTY_PATH = path.resolve(__dirname, "client", "src", "shims", "empty.ts");

// Patterns that match SES-related imports
function isSesImport(id: string): boolean {
  // Normalize path separators
  const normalizedId = id.replace(/\\/g, '/');
  
  // Direct package imports
  if (normalizedId === 'ses' || 
      normalizedId === '@endo/lockdown' ||
      normalizedId === '@endo/ses' ||
      normalizedId === '@endo/init' ||
      normalizedId.startsWith('ses/') ||
      normalizedId.startsWith('@endo/')) {
    return true;
  }
  
  // Node_modules paths containing SES
  if (normalizedId.includes('node_modules/ses/') ||
      normalizedId.includes('node_modules/@endo/') ||
      normalizedId.includes('/ses/dist/') ||
      normalizedId.includes('/ses/src/')) {
    return true;
  }
  
  // Lockdown-install specifically (used by wallet libraries)
  if (normalizedId.includes('lockdown-install') ||
      normalizedId.includes('lockdown.js') ||
      normalizedId.includes('lockdown.mjs') ||
      normalizedId.includes('lockdown.cjs')) {
    return true;
  }
  
  return false;
}

export function disableSesLockdown(): Plugin {
  return {
    name: "disable-ses-lockdown",
    enforce: "pre", // Run before all other plugins
    
    // Process generated chunks after bundling - remove SES code patterns
    generateBundle(options, bundle) {
      // Process all chunks, especially wallet-vendor
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'chunk' && (fileName.includes('wallet-vendor') || fileName.includes('lockdown'))) {
          let code = chunk.code;
          
          // Remove specific SES-related console calls (only SES messages, not all console)
          const sesPatterns = [
            // Pattern 1: console.warn("SES Removing...")
            /console\.(warn|log|error|info|debug)\(["']SES[^"']*Removing[^"']*["']\)/g,
            // Pattern 2: console.warn("Removing intrinsics...")
            /console\.(warn|log|error|info|debug)\(["']Removing[^"']*intrinsics[^"']*["']\)/g,
            // Pattern 3: Template literals
            /console\.(warn|log|error|info|debug)\(`[^`]*SES[^`]*Removing[^`]*`\)/g,
            /console\.(warn|log|error|info|debug)\(`[^`]*Removing[^`]*intrinsics[^`]*`\)/g,
            // Pattern 4: String concatenation (minified)
            /console\.(warn|log|error|info|debug)\([^)]*["']SES["'][^)]*\+[^)]*["']Removing[^)]*\)/g,
            /console\.(warn|log|error|info|debug)\([^)]*["']Removing["'][^)]*\+[^)]*["']intrinsics[^)]*\)/g,
          ];
          
          for (const pattern of sesPatterns) {
            code = code.replace(pattern, 'void 0');
          }
          
          chunk.code = code;
        }
      }
    },
    
    resolveId(id: string, importer?: string) {
      // Check if this is a SES-related import
      if (isSesImport(id)) {
        console.log(`[SES Block] Redirecting import: ${id}`);
        return SES_EMPTY_PATH;
      }
      
      return null;
    },
    
    load(id: string) {
      // If somehow SES code is loaded, replace it with empty module
      const normalizedId = id.replace(/\\/g, '/');
      if (isSesImport(normalizedId)) {
        console.log(`[SES Block] Replacing module: ${id}`);
        return `// SES/Lockdown blocked - replaced with empty module\nexport {};`;
      }
      
      return null;
    },
    
    transform(code: string, id: string) {
      // Skip HTML files - don't transform our SES blocking script
      if (id.endsWith('.html')) {
        return null;
      }
      
      // AGGRESSIVE: Strip ALL SES code from ANY file (not just node_modules)
      // This catches SES that might be bundled into our own code
      // Check for SES-related content but be more specific to avoid false positives
      const hasSesContent = (code.includes('lockdown') && (code.includes('SES') || code.includes('@endo'))) || 
          code.includes('SES Removing') || 
          code.includes('unpermitted intrinsics') ||
          code.includes('lockdown-install') ||
          code.includes('SES_UNCAUGHT_EXCEPTION') ||
          code.includes('@endo') ||
          (code.includes('repairIntrinsics') && code.includes('lockdown')) ||
          code.includes('Removing intrinsics') ||
          (code.includes('MapPrototype') && code.includes('getOrInsert')) ||
          (code.includes('WeakMapPrototype') && code.includes('getOrInsert')) ||
          (code.includes('DatePrototype') && code.includes('toTemporalInstant'));
      
      if (hasSesContent) {
        let transformed = code;
        
        // Remove only SES-related console calls (not all console calls)
        // Pattern 1: Simple string literals with quotes
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*['"]SES[^'"]*Removing[^'"]*['"][^)]*\)/g, 'void 0');
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*['"]Removing[^'"]*intrinsics[^'"]*['"][^)]*\)/g, 'void 0');
        
        // Pattern 2: Template literals
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*`[^`]*SES[^`]*Removing[^`]*`[^)]*\)/g, 'void 0');
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*`[^`]*Removing[^`]*intrinsics[^`]*`[^)]*\)/g, 'void 0');
        
        // Pattern 3: String concatenation (minified)
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*['"]SES["'][^)]*\+[^)]*["']Removing[^)]*\)/g, 'void 0');
        transformed = transformed.replace(/console\.(warn|log|error|info|debug)\s*\(\s*['"]Removing["'][^)]*\+[^)]*["']intrinsics[^)]*\)/g, 'void 0');
        
        // Replace all lockdown() calls with no-ops
        transformed = transformed.replace(/\blockdown\s*\(\s*\)/g, '(() => {})()');
        transformed = transformed.replace(/\blockdown\s*\(\s*\{[^}]*\}\s*\)/g, '(() => {})()');
        transformed = transformed.replace(/\blockdown\s*\(\s*\{[^}]*\}[^)]*\)/g, '(() => {})()');
        transformed = transformed.replace(/\.lockdown\s*\(/g, '.noop(');
        transformed = transformed.replace(/lockdown\s*\(\s*options\s*\)/g, '(() => {})()');
        
        // Replace harden calls with identity function
        transformed = transformed.replace(/\bharden\s*\(\s*([^)]+)\s*\)/g, '($1)');
        
        // Replace repairIntrinsics
        transformed = transformed.replace(/\brepairIntrinsics\s*\(\s*\)/g, '(() => {})()');
        transformed = transformed.replace(/\brepairIntrinsics\s*\(\s*[^)]*\)/g, '(() => {})()');
        
        // Remove string literals containing SES messages
        transformed = transformed.replace(/SES Removing[^\n]*/g, '');
        transformed = transformed.replace(/unpermitted intrinsics[^\n]*/g, '');
        transformed = transformed.replace(/SES_UNCAUGHT_EXCEPTION[^\n]*/g, '');
        
        // Remove SES_UNCAUGHT_EXCEPTION error throwing
        transformed = transformed.replace(/throw\s+new\s+Error\s*\(\s*["']SES_UNCAUGHT_EXCEPTION[^"']*["']\)/g, '');
        transformed = transformed.replace(/SES_UNCAUGHT_EXCEPTION\s*:/g, '');
        
        // Remove entire lockdown-install.js execution blocks
        transformed = transformed.replace(/lockdown-install\.js[^\n]*/g, '');
        transformed = transformed.replace(/require\(["']lockdown-install["']\)/g, 'undefined');
        transformed = transformed.replace(/import\(["']lockdown-install["']\)/g, 'Promise.resolve(undefined)');
        transformed = transformed.replace(/from\s+["']lockdown-install["']/g, 'from "empty"');
        
        // Remove catch blocks that handle SES_UNCAUGHT_EXCEPTION
        transformed = transformed.replace(/catch\s*\([^)]*\)\s*\{[^}]*SES_UNCAUGHT_EXCEPTION[^}]*\}/g, 'catch(e){}');
        // Remove entire blocks that log SES messages
        transformed = transformed.replace(/if\s*\([^)]*\)\s*\{[^}]*console\.(warn|log|error|info)\s*\(\s*[^)]*SES[^)]*\)[^}]*\}/g, '');
        transformed = transformed.replace(/if\s*\([^)]*\)\s*\{[^}]*console\.(warn|log|error|info)\s*\(\s*[^)]*Removing[^)]*intrinsics[^)]*\)[^}]*\}/g, '');
        
        // Remove ReferenceError related to SES TDZ issues
        transformed = transformed.replace(/throw\s+new\s+ReferenceError\s*\(\s*["']can't access lexical declaration[^"']*["']\)/g, '');
        transformed = transformed.replace(/ReferenceError:\s*can't access lexical declaration[^\n]*/g, '');
        
        // Fix TDZ issues by ensuring proper initialization order
        // Replace problematic patterns that cause TDZ errors
        transformed = transformed.replace(/(const|let)\s+(\w+)\s*=\s*\([^)]*\)\s*=>\s*\{[^}]*\2[^}]*\}/g, (match, decl, varName) => {
          // If a variable references itself in initialization, wrap it
          return `var ${varName}; ${decl} ${varName} = (() => { const temp = {}; ${varName} = temp; return temp; })()`;
        });
        
        // Remove entire SES error throwing blocks
        transformed = transformed.replace(/throw\s+new\s+Error\s*\(\s*["']SES[^"']*["']\)/g, '');
        transformed = transformed.replace(/throw\s+new\s+Error\s*\(\s*["']Removing[^"']*["']\)/g, '');
        
        // Replace SES Compartment usage
        transformed = transformed.replace(/new\s+Compartment\s*\(/g, 'new (function() { return {}; })(');
        
        // Block SES from modifying prototypes
        transformed = transformed.replace(/Object\.defineProperty\s*\(\s*[^,]+,\s*["']lockdown["'][^)]*\)/g, '');
        transformed = transformed.replace(/Object\.defineProperty\s*\(\s*[^,]+,\s*["']harden["'][^)]*\)/g, '');
        
        return { code: transformed, map: null };
      }
      
      return null;
    },
  };
}
