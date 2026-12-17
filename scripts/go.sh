cd "$(dirname "$0")/.."
for f in solve trace reach; do node_modules/.bin/esbuild scripts/$f.ts --bundle --platform=node --outfile=scripts/$f.cjs --log-level=error; done
node scripts/solve.cjs "$@"; node scripts/trace.cjs "$@" 2>/dev/null | grep -v unsolved
