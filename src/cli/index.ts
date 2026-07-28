import { Command } from 'commander';
import consola from 'consola';
import pkg from '../../package.json' with { type: 'json' };
import { registerAnim } from './commands/anim.js';
import { registerAscii } from './commands/ascii.js';
import { registerDraw } from './commands/draw.js';
import { registerExport } from './commands/export.js';
import { registerImport } from './commands/import.js';
import { registerNew } from './commands/new.js';

/** Build the root command (exported for testing). */
export function createProgram(): Command {
  const program = new Command();
  program
    .name('dfh')
    .description('Dot Frame Helper — create pixel art from the shell')
    .version(pkg.version, '-v, --version')
    .option('--quiet', 'suppress progress output');

  program.hook('preAction', (thisCommand) => {
    if (thisCommand.opts().quiet) {
      consola.level = -1;
    }
  });

  registerNew(program);
  registerDraw(program);
  registerExport(program);
  registerAscii(program);
  registerAnim(program);
  registerImport(program);
  return program;
}

/** CLI entry point. */
export async function run(argv: readonly string[] = process.argv): Promise<void> {
  const program = createProgram();
  program.exitOverride();
  try {
    // Normalize `-V` (capital) to `-v` so both short flags print the version.
    const normalized = argv.map((a) => (a === '-V' ? '-v' : a));
    await program.parseAsync(normalized);
  } catch (err) {
    if (err instanceof Error && 'exitCode' in err) {
      // commander-generated exits (help/version/usage errors).
      process.exitCode = (err as { exitCode: number }).exitCode;
      return;
    }
    consola.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}

// Run when executed directly — either as `node dist/cli/index.cjs` or via the
// `bin/dfh` wrapper (which `require()`s this file, setting `require.main`).
const invokedPath = process.argv[1]?.replace(/\\/g, '/');
const isDirectRun =
  invokedPath !== undefined &&
  (invokedPath.endsWith('/dist/cli/index.cjs') ||
    invokedPath.endsWith('/src/cli/index.ts') ||
    /(^|\/)dfh$/.test(invokedPath) ||
    invokedPath.endsWith('/bin/dfh'));

if (isDirectRun) {
  void run();
}
