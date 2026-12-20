import { readFileSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import ts from 'typescript';
import { exceptions, forbiddenEdge, type Dependency } from './rules';

const root = join(__dirname, '../../../..');
const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs'];
type Sources = Map<string, string>;

function resolveTarget(from: string, specifier: string, sources: Sources): string {
  let path: string;
  if (specifier.startsWith('.')) path = posix.join(posix.dirname(from), specifier);
  else if (specifier.startsWith('@/')) path = posix.join('app/src', specifier.slice(2));
  else if (specifier.startsWith('@binwhere/')) {
    const [name, ...parts] = specifier.slice('@binwhere/'.length).split('/');
    path = posix.join('packages', name, ...(parts.length ? parts : ['src/index']));
  } else return specifier;

  if (sources.has(path)) return path;
  const base = path.replace(/\.[cm]?jsx?$/, '');
  for (const suffix of ['', '/index']) {
    for (const ext of extensions) {
      if (sources.has(base + suffix + ext)) return base + suffix + ext;
    }
  }
  return path;
}

function dependencies(file: ts.SourceFile, sources: Sources): Dependency[] {
  const from = file.fileName;
  const edges: Dependency[] = [];
  const initializers = new Map<string, ts.Expression>();
  function add(node: ts.Node, typeOnly: boolean) {
    const specifier = ts.isStringLiteralLike(node) ? node.text : node.getText(file);
    edges.push({ from, specifier, typeOnly, target: resolveTarget(from, specifier, sources) });
  }
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      initializers.set(node.name.text, node.initializer);
    } else if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const onlyTypes = !!bindings && ts.isNamedImports(bindings) && !clause?.name
        && bindings.elements.length > 0 && bindings.elements.every(item => item.isTypeOnly);
      add(node.moduleSpecifier, !!clause?.isTypeOnly || onlyTypes);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const clause = node.exportClause;
      add(node.moduleSpecifier, node.isTypeOnly || (!!clause && ts.isNamedExports(clause)
        && clause.elements.length > 0 && clause.elements.every(item => item.isTypeOnly)));
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, node.isTypeOnly);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal, true);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteralLike(argument)) {
        add(argument, false);
      } else {
        const value = argument && ts.isIdentifier(argument) && initializers.get(argument.text);
        const specifier = node.getText(file) + (value ? ' via ' + value.getText(file) : '');
        edges.push({ from, specifier, typeOnly: false, target: '' });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return edges;
}

export function checkBoundaries(sources: Sources, allowed: readonly string[] = []): string[] {
  const remaining = new Set(allowed);
  const errors: string[] = [];
  const clients = new Set<string>();
  const graph = new Map<string, Dependency[]>();
  for (const [path, source] of sources) {
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    if (path.startsWith('app/src/hooks/') || file.statements.some(s =>
      ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression) && s.expression.text === 'use client')) {
      clients.add(path);
    }
    graph.set(path, dependencies(file, sources));
  }

  // Server-only imports can leak through a re-export or an otherwise shared helper.
  for (const path of clients) {
    for (const edge of graph.get(path) ?? []) {
      if (!edge.typeOnly && graph.has(edge.target)) clients.add(edge.target);
    }
  }

  const done = new Set<string>();
  const stack: string[] = [];
  function walk(path: string) {
    if (stack.includes(path)) {
      errors.push('A08 ' + [...stack.slice(stack.indexOf(path)), path].join(' -> '));
      return;
    }
    if (done.has(path)) return;
    stack.push(path);
    for (const edge of graph.get(path) ?? []) {
      const rule = forbiddenEdge(edge, clients.has(path));
      if (rule) {
        const key = `${rule} ${path} ${edge.typeOnly ? 'type' : 'value'} ${edge.specifier}`;
        if (!remaining.delete(key)) errors.push(key);
      }
      if (!edge.typeOnly && graph.has(edge.target)) walk(edge.target);
    }
    stack.pop();
    done.add(path);
  }
  for (const path of graph.keys()) walk(path);
  for (const key of remaining) errors.push('Unused exception: ' + key);
  return errors;
}

function main() {
  const sources: Sources = new Map();
  for (const dir of ['app/src', 'mobile/src', 'packages/core/src', 'packages/mcp/src']) {
    for (const file of ts.sys.readDirectory(join(root, dir), extensions)) {
      if (/\.(test|spec|d)\.[^.]+$/.test(file)) continue;
      sources.set(relative(root, file).split(sep).join('/'), readFileSync(file, 'utf8'));
    }
  }
  for (const file of ['mobile/App.tsx', 'mobile/index.ts']) sources.set(file, readFileSync(join(root, file), 'utf8'));
  const errors = checkBoundaries(sources, exceptions);

  // The ES-only Core compilation also rejects ambient browser, Node and native globals.
  const config = join(root, 'packages/core/tsconfig.json');
  const parsed = ts.readConfigFile(config, ts.sys.readFile);
  if (parsed.error) throw new Error(ts.flattenDiagnosticMessageText(parsed.error.messageText, '\n'));
  const { options, fileNames, errors: configErrors } = ts.parseJsonConfigFileContent(
    parsed.config, ts.sys, dirname(config), { types: [], lib: ['lib.es2020.d.ts'] },
  );
  const diagnostics = [...configErrors, ...ts.getPreEmitDiagnostics(ts.createProgram(fileNames, options))];
  for (const d of diagnostics) {
    errors.push(`A02 ${d.file?.fileName ?? config} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`PASS architecture A01–A08 (${sources.size} files, ${exceptions.length} existing exceptions)`);
  }
}

if (require.main === module) main();
