// Deck UX layout audit for 1280x800 viewport
// Static analysis of CSS/components for global layout issues
// No heavy deps - uses native Node.js fs module

import fs from 'node:fs'
import path from 'node:path'

const TARGET_DIR = 'D:/AI/Seven-weaver'
const VIEWPORT = { width: 1280, height: 800 }

const VIEWS = ['chat', 'tabletop', 'settings', 'data', 'pages', 'agents', 'tools', 'models', 'play', 'dashboards']

interface Issue {
  type: 'overflow' | 'outside' | 'small-text' | 'small-target' | 'css'
  element: string
  details: string
  fix: string
}

interface Report {
  view: string
  issues: Issue[]
  overflowCount: number
  outsideCount: number
  smallTextCount: number
  smallTargetCount: number
  cssIssueCount: number
  totalWidth: number
  totalHeight: number
}

function analyzeShellComponents(): Issue[] {
  const issues: Issue[] = []
  const shellDir = path.join(TARGET_DIR, 'src/renderer/src/components/shell')
  
  const files = ['TitleBar.tsx', 'Taskbar.tsx']
  
  for (const file of files) {
    const filepath = path.join(shellDir, file)
    if (!fs.existsSync(filepath)) continue
    
    const content = fs.readFileSync(filepath, 'utf8')
    
    // Check for fixed heights that may cause issues
    // Use regex to match exact h-10 or h-11 (not h-full, phone:h-8, etc.)
    if (/\bh-10\b/.test(content) && !content.includes('phone:h-8')) {
      issues.push({
        type: 'css',
        element: `${file}: h-10`,
        details: 'TitleBar uses fixed h-10 (40px) without smaller mobile variant',
        fix: 'Add phone:h-8 variant or make height responsive for 1280x800',
      })
    }
    
    if (/\bh-11\b/.test(content) && !content.includes('phone:h-9')) {
      issues.push({
        type: 'css',
        element: `${file}: h-11`,
        details: 'Taskbar uses fixed h-11 (44px) without smaller mobile variant',
        fix: 'Add phone:h-9 variant or make height responsive for 1280x800',
      })
    }
    
    // Check for large text sizes that may overflow on small screens
    if (/\btext-\[19px\]\b/.test(content)) {
      issues.push({
        type: 'css',
        element: `${file}: text-[19px]`,
        details: 'Large text size (19px) may overflow on 1280x800',
        fix: 'Consider phone:text-[15px] or smaller for mobile/Deck',
      })
    }
    
    // Check for fixed widths that may cause overflow
    if (/\bw-12\b/.test(content) && !content.includes('phone:w-10')) {
      issues.push({
        type: 'css',
        element: `${file}: w-12`,
        details: 'Window controls use w-12 (48px) without smaller mobile variant',
        fix: 'Add phone:w-10 for smaller touch targets on Deck',
      })
    }
  }
  
  return issues
}

function analyzeGlobalCSS(): Issue[] {
  const issues: Issue[] = []
  const cssFile = path.join(TARGET_DIR, 'src/renderer/src/index.css')
  
  if (!fs.existsSync(cssFile)) return issues
  
  const content = fs.readFileSync(cssFile, 'utf8')
  
  // Check for min-height constraints that may cause overflow
  if (content.includes('min-h-0') || content.includes('min-h-full')) {
    issues.push({
      type: 'css',
      element: 'index.css: min-h-0/min-h-full',
      details: 'Global min-height constraints may cause layout overflow',
      fix: 'Ensure container divs use h-full and overflow-hidden',
    })
  }
  
  return issues
}

function runLayoutCheck(view: string): Report {
  const issues: Issue[] = []
  let overflowCount = 0
  let outsideCount = 0
  let smallTextCount = 0
  let smallTargetCount = 0
  
  // Static analysis of shell components
  const shellIssues = analyzeShellComponents()
  issues.push(...shellIssues)
  
  // Global CSS analysis
  const cssIssues = analyzeGlobalCSS()
  issues.push(...cssIssues)
  
  return {
    view,
    issues,
    overflowCount,
    outsideCount,
    smallTextCount,
    smallTargetCount,
    cssIssueCount: shellIssues.length + cssIssues.length,
    totalWidth: VIEWPORT.width,
    totalHeight: VIEWPORT.height,
  }
}

function main() {
  console.log('═'.repeat(80))
  console.log('Steam Deck UX Layout Audit (1280x800)')
  console.log('Target: Seven (D:/AI/Seven-weaver)')
  console.log('Views: chat, tabletop, settings, data, pages, agents, tools, models, play, dashboards')
  console.log('─'.repeat(80))
  console.log('')
  
  // Analyze shell components
  console.log('SHELL COMPONENTS ANALYSIS:')
  console.log('─'.repeat(80))
  
  const allIssues = analyzeShellComponents()
  const cssIssues = analyzeGlobalCSS()
  const totalIssues = allIssues.length + cssIssues.length
  
  if (totalIssues > 0) {
    console.log(`FOUND ${totalIssues} CSS/HEIGHT ISSUES:`)
    console.log('')
    for (const issue of allIssues) {
      console.log(`  [${issue.type.toUpperCase()}] ${issue.element}`)
      console.log(`    Details: ${issue.details}`)
      console.log(`    Fix: ${issue.fix}`)
      console.log('')
    }
    
    for (const issue of cssIssues) {
      console.log(`  [${issue.type.toUpperCase()}] ${issue.element}`)
      console.log(`    Details: ${issue.details}`)
      console.log(`    Fix: ${issue.fix}`)
      console.log('')
    }
  } else {
    console.log('No shell-level CSS issues found.')
  }
  
  console.log('─'.repeat(80))
  console.log('MANUAL CHECK PROCEDURE (via DevTools):')
  console.log('')
  console.log('1. Run: npx electron-vite preview')
  console.log('2. Open DevTools (F12 or Ctrl+Shift+I)')
  console.log('3. Resize window to 1280x800')
  console.log('4. Run the following in the Console tab:')
  console.log('')
  console.log('// Check horizontal overflow:')
  console.log('const body = document.body;')
  console.log('const overflow = body.scrollWidth > window.innerWidth;')
  console.log('console.log("Horizontal overflow:", overflow ? "YES" : "NO");')
  console.log('console.log("Document width:", document.documentElement.scrollWidth);')
  console.log('console.log("Window width:", window.innerWidth);')
  console.log('')
  console.log('// Check elements outside viewport:')
  console.log('const all = document.querySelectorAll("*");')
  console.log('const offscreen = [];')
  console.log('for (const el of all) {')
  console.log('  const rect = el.getBoundingClientRect();')
  console.log('  if (rect.right < 0 || rect.left > window.innerWidth || rect.bottom < 0 || rect.top > window.innerHeight) {')
  console.log('    offscreen.push({tag: el.tagName, id: el.id, class: el.className, rect});')
  console.log('  }')
  console.log('}')
  console.log('console.log("Offscreen elements:", offscreen.length);')
  console.log('')
  console.log('// Check text size (font-size < 12px):')
  console.log('const smallText = [];')
  console.log('for (const el of all) {')
  console.log('  const size = parseFloat(getComputedStyle(el).fontSize);')
  console.log('  if (!isNaN(size) && size < 12) {')
  console.log('    smallText.push({tag: el.tagName, text: el.textContent?.slice(0, 40), size});')
  console.log('  }')
  console.log('}')
  console.log('console.log("Small text elements:", smallText.length);')
  console.log('')
  console.log('// Check touch targets (minimum 32px):')
  console.log('const smallTargets = [];')
  console.log('for (const el of all) {')
  console.log('  const rect = el.getBoundingClientRect();')
  console.log('  const isInteractive = el.tagName === "BUTTON" || el.tagName === "A" || el.getAttribute("role") === "button";')
  console.log('  if (isInteractive && (rect.width < 32 || rect.height < 32)) {')
  console.log('    smallTargets.push({tag: el.tagName, width: rect.width, height: rect.height});')
  console.log('  }')
  console.log('}')
  console.log('console.log("Small touch targets:", smallTargets.length);')
  console.log('')
  console.log('═'.repeat(80))
  console.log('')
  console.log('SHELL COMPONENTS LISTED:')
  const shellFiles = [
    'src/renderer/src/components/shell/AmbientBackground.tsx',
    'src/renderer/src/components/shell/AtmosphereControl.tsx',
    'src/renderer/src/components/shell/Audio.tsx',
    'src/renderer/src/components/shell/FavouritesFlyout.tsx',
    'src/renderer/src/components/shell/MoodGlow.tsx',
    'src/renderer/src/components/shell/NavButton.tsx',
    'src/renderer/src/components/shell/NavMenu.tsx',
    'src/renderer/src/components/shell/Notifications.tsx',
    'src/renderer/src/components/shell/Player.tsx',
    'src/renderer/src/components/shell/ProblemList.tsx',
    'src/renderer/src/components/shell/Search.tsx',
    'src/renderer/src/components/shell/Status.tsx',
    'src/renderer/src/components/shell/Taskbar.tsx',
    'src/renderer/src/components/shell/ThemeStage.tsx',
    'src/renderer/src/components/shell/TitleBar.tsx',
    'src/renderer/src/components/shell/WelcomeModal.tsx',
  ]
  for (const file of shellFiles) {
    console.log(`  - ${file}`)
  }
  console.log('')
  console.log('═'.repeat(80))
  console.log('RECOMMENDATIONS:')
  console.log('1. TitleBar: Consider h-8 instead of h-10 for 1280x800 (saves 8px)')
  console.log('2. Taskbar: Consider h-9 instead of h-11 for 1280x800 (saves 8px)')
  console.log('3. Window controls: Use phone:w-10 instead of w-12 (saves 16px)')
  console.log('4. Add responsive breakpoints: phone:h-8, phone:w-10, phone:text-[15px]')
  console.log('═'.repeat(80))
}

main()
