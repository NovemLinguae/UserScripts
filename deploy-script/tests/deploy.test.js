/* eslint-disable security/detect-non-literal-fs-filename, jsdoc/check-tag-names */
/** @jest-environment node */

// Runs the real scripts in a temporary git repo, against a fake API server.

const fs = require( 'fs' );
const http = require( 'http' );
const os = require( 'os' );
const path = require( 'path' );
const { execFileSync, spawn } = require( 'child_process' );

jest.setTimeout( 60000 );

let directory;
let repo;
let server;
let requests;
let onwiki;
let overrides;

function git( ...args ) {
	return execFileSync( 'git', [ '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args ], { cwd: repo, encoding: 'utf8', stdio: 'pipe' } ).trim();
}

function write( file, text ) {
	const filePath = path.join( repo, file );
	fs.mkdirSync( path.dirname( filePath ), { recursive: true } );
	fs.writeFileSync( filePath, text );
}

function run( args, env = {} ) {
	return new Promise( ( resolve, reject ) => {
		const child = spawn( process.execPath, [ path.join( repo, 'deploy-script', 'deploy.js' ), ...args ], { cwd: os.tmpdir(), env: { ...process.env, ...env }, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
		let output = '';
		child.stdout.on( 'data', ( data ) => {
			output += data;
		} );
		child.stderr.on( 'data', ( data ) => {
			output += data;
		} );
		child.on( 'error', reject );
		child.on( 'close', ( code ) => resolve( { code, output } ) );
	} );
}

function getReply( form ) {
	const action = form.get( 'action' );
	const kind = form.get( 'type' ) || ( action === 'query' ? 'revisions' : action );
	if ( overrides[ kind ] ) {
		return overrides[ kind ]( form );
	}
	switch ( kind ) {
		case 'login':
			return action === 'login' ? { login: { result: 'Success' } } : { query: { tokens: { logintoken: 'login-token' } } };
		case 'csrf':
			return { query: { tokens: { csrftoken: 'csrf-token' } } };
		case 'edit':
			onwiki[ form.get( 'title' ) ] = { content: form.get( 'text' ), comment: form.get( 'summary' ) };
			return { edit: { result: 'Success' } };
		default:
			return { query: { pages: form.get( 'titles' ).split( '|' ).map( ( title ) => onwiki[ title ] ?
				{ title, revisions: [ { user: 'Someone', timestamp: '2026-01-01T00:00:00Z', comment: onwiki[ title ].comment, slots: { main: { content: onwiki[ title ].content } } } ] } :
				{ title, missing: true } ) } };
	}
}

const edits = () => requests.filter( ( { form } ) => form.get( 'action' ) === 'edit' );

beforeEach( async () => {
	directory = fs.mkdtempSync( path.join( os.tmpdir(), 'deploy-test-' ) );
	repo = path.join( directory, 'repo' );
	fs.mkdirSync( repo );
	requests = [];
	onwiki = {};
	overrides = {};
	server = http.createServer( ( request, response ) => {
		let body = '';
		request.on( 'data', ( chunk ) => {
			body += chunk;
		} );
		request.on( 'end', () => {
			const form = new URLSearchParams( body );
			requests.push( { form, cookie: request.headers.cookie } );
			if ( form.get( 'type' ) === 'login' ) {
				response.setHeader( 'Set-Cookie', [ 'session=initial; Path=/', 'other=abc; Path=/' ] );
			} else if ( form.get( 'action' ) === 'login' ) {
				response.setHeader( 'Set-Cookie', 'session=authenticated; Path=/' );
			}
			const reply = getReply( form );
			response.statusCode = reply.status || 200;
			response.end( JSON.stringify( reply ) );
		} );
	} );
	await new Promise( ( resolve ) => {
		server.listen( 0, '127.0.0.1', resolve );
	} );

	for ( const file of [ 'deploy.js', 'publish.js' ] ) {
		write( `deploy-script/${ file }`, fs.readFileSync( path.join( __dirname, '..', file ) ) );
	}
	write( 'deploy.projects.json', JSON.stringify( {
		apiUrl: `http://127.0.0.1:${ server.address().port }/api.php`,
		pageTitlePrefix: 'User:Example/',
		commitLinkPrefix: 'github:Example/Repo/commit/',
		projects: {
			Joined: { type: 'concatenate', modules: 'modules/', main: 'main.js' },
			Bundled: { type: 'bundle', build: 'node build.js', main: 'dist/out.js' },
			Singles: { type: 'copy', source: 'src/' }
		}
	} ) );
	write( 'deploy.credentials.json', JSON.stringify( { WIKIPEDIA_USERNAME: 'example@bot', WIKIPEDIA_PASSWORD: 'secret' } ) );
	write( '.gitignore', 'deploy.credentials.json\ndist\nnode_modules\nsandbox.js\n' );
	write( 'Joined/modules/b.js', 'export class B {}\n' );
	write( 'Joined/modules/a.js', '// <nowiki>\r\nimport X from "x";\r\nexport class A {}\r\n// </nowiki>\r\n' );
	write( 'Joined/modules/sandbox.js', 'ignoredByGit();' );
	write( 'Joined/main.js', 'const X = require("x");\r\nrun();\r\n' );
	write( 'Bundled/build.js', 'const fs = require( "fs" ); fs.mkdirSync( "dist", { recursive: true } ); fs.writeFileSync( "dist/out.js", "bundled();" );' );
	write( 'Bundled/package-lock.json', '{}' );
	write( 'Bundled/node_modules/.package-lock.json', '{}' );
	write( 'Singles/src/One.js', 'one();\n' );

	execFileSync( 'git', [ 'init', '--quiet', '--bare', '-b', 'master', path.join( directory, 'origin.git' ) ] );
	git( 'init', '--quiet', '-b', 'master' );
	git( 'config', 'core.autocrlf', 'false' );
	git( 'remote', 'add', 'origin', path.join( directory, 'origin.git' ) );
	git( 'add', '.' );
	git( 'commit', '--quiet', '-m', 'Initial' );
	git( 'push', '--quiet', '-u', 'origin', 'master' );
} );

afterEach( async () => {
	await new Promise( ( resolve ) => {
		server.close( resolve );
	} );
	fs.rmSync( directory, { recursive: true, force: true, maxRetries: 5 } );
} );

test( 'deploys every type of project, then skips unchanged pages', async () => {
	const hash = git( 'rev-parse', 'HEAD' );
	const result = await run( [] );
	expect( result.output ).toContain( 'Saved 3 page(s)' );
	expect( result.code ).toBe( 0 );
	expect( Object.keys( onwiki ) ).toEqual( [ 'User:Example/Joined.js', 'User:Example/Bundled.js', 'User:Example/One.js' ] );
	expect( edits()[ 0 ].cookie ).toBe( 'session=authenticated; other=abc' );
	expect( edits()[ 0 ].form.get( 'token' ) ).toBe( 'csrf-token' );
	expect( edits()[ 0 ].form.get( 'summary' ) ).toBe( `Deploy [[github:Example/Repo/commit/${ hash }|${ hash.slice( 0, 8 ) }]] (deploy.js)` );

	const joined = onwiki[ 'User:Example/Joined.js' ].content;
	expect( joined ).toMatch( /^\/\/ <nowiki>\n\n[^]*\/\/ <\/nowiki>$/ );
	expect( joined ).toMatch( /class A {}[^]*class B {}[^]*\$\(async function\(\) {[^]*run\(\);/ );
	expect( joined ).toContain( '// === modules/a.js ===' );
	expect( joined ).not.toMatch( /import X|export class|require\("x"\)|ignoredByGit/ );
	expect( onwiki[ 'User:Example/Bundled.js' ].content ).toContain( 'bundled();' );
	expect( onwiki[ 'User:Example/One.js' ].content ).toBe( 'one();\n' );

	requests = [];
	const second = await run( [ '--all' ] );
	expect( second.output ).toContain( 'Nothing to deploy' );
	expect( requests ).toHaveLength( 1 );
} );

test( 'pulls the latest master and switches back to the original branch', async () => {
	const oldHash = git( 'rev-parse', 'HEAD' );
	write( 'Singles/src/One.js', 'newer();\n' );
	git( 'commit', '--quiet', '-am', 'Newer' );
	git( 'push', '--quiet' );
	git( 'checkout', '--quiet', '-b', 'feature' );
	write( 'Singles/src/One.js', 'feature();\n' );
	git( 'commit', '--quiet', '-am', 'Feature' );
	git( 'branch', '--quiet', '-f', 'master', oldHash );

	const result = await run( [ '--name=One' ] );
	expect( result.code ).toBe( 0 );
	expect( onwiki[ 'User:Example/One.js' ].content ).toBe( 'newer();\n' );
	expect( git( 'branch', '--show-current' ) ).toBe( 'feature' );
} );

test( 'refuses uncommitted changes and unpushed commits', async () => {
	write( 'Singles/src/Two.js', 'two();\n' );
	expect( ( await run( [ '--all' ] ) ).output ).toContain( 'uncommitted changes or untracked files' );
	git( 'add', '.' );
	git( 'commit', '--quiet', '-m', 'Not pushed' );
	const result = await run( [ '--all' ] );
	expect( result.output ).toContain( 'commits that aren\'t on GitHub' );
	expect( result.code ).toBe( 1 );
	expect( requests ).toHaveLength( 0 );
} );

test( '--no-pull deploys the working copy and says so', async () => {
	git( 'checkout', '--quiet', '-b', 'feature' );
	git( 'commit', '--quiet', '--allow-empty', '-m', 'Not pushed' );
	write( 'Singles/src/One.js', 'draft();\n' );
	const hash = git( 'rev-parse', 'HEAD' ).slice( 0, 8 );
	expect( ( await run( [ '--name=One', '--no-pull' ] ) ).code ).toBe( 0 );
	expect( onwiki[ 'User:Example/One.js' ] ).toEqual( {
		content: 'draft();\n',
		comment: `Deploy ${ hash } from branch feature with uncommitted changes (deploy.js)`
	} );
} );

test( '--dry-run needs no credentials and warns about edits made onwiki', async () => {
	fs.unlinkSync( path.join( repo, 'deploy.credentials.json' ) );
	onwiki[ 'User:Example/One.js' ] = { content: 'hotfix();', comment: 'quick fix' };
	onwiki[ 'User:Example/Joined.js' ] = { content: 'old', comment: 'refactor (publish.php)' };
	const result = await run( [ '--all', '--dry-run' ] );
	expect( result.code ).toBe( 0 );
	expect( result.output.match( /WARNING/g ) ).toHaveLength( 1 );
	expect( result.output ).toContain( 'quick fix' );
	expect( requests ).toHaveLength( 1 );
	expect( ( await run( [ '--all' ] ) ).output ).toContain( 'deploy.credentials.json not found' );
} );

test.each( [
	[ '--dry-run', { npm_config_dry_run: 'true' } ],
	[ '--no-pull', { npm_config_pull: '' } ],
	[ '--name=One', { npm_config_name: 'One' } ]
] )( 'stops if npm swallowed %s', async ( option, env ) => {
	const result = await run( [], env );
	expect( result.code ).toBe( 1 );
	expect( result.output ).toContain( `npm run deploy -- ${ option }` );
	expect( requests ).toHaveLength( 0 );
} );

test( 'a failed build stops the deploy before contacting the API', async () => {
	write( 'Bundled/build.js', 'process.exit( 1 );' );
	const result = await run( [ '--all', '--no-pull' ] );
	expect( result.code ).toBe( 1 );
	expect( requests ).toHaveLength( 0 );
} );

test( 'one failed edit does not stop the others', async () => {
	let count = 0;
	overrides.edit = () => ++count === 1 ? { error: { code: 'protectedpage' } } : { edit: { result: 'Success' } };
	const result = await run( [ '--all' ] );
	expect( result.code ).toBe( 1 );
	expect( result.output ).toContain( '1 of 3 edits failed' );
	expect( edits() ).toHaveLength( 3 );
} );

test.each( [
	[ 'HTTP failure', 'revisions', { status: 500 }, 'HTTP error' ],
	[ 'missing login token', 'login', { query: {} }, 'login token' ],
	[ 'anonymous CSRF token', 'csrf', { query: { tokens: { csrftoken: '+\\' } } }, 'CSRF token' ]
] )( '%s exits nonzero before editing', async ( description, kind, reply, message ) => {
	overrides[ kind ] = () => reply;
	const result = await run( [ '--all' ] );
	expect( result.code ).toBe( 1 );
	expect( result.output ).toContain( message );
	expect( edits() ).toHaveLength( 0 );
} );

test( 'rejected login exits nonzero before editing', async () => {
	overrides.login = ( form ) => form.get( 'action' ) === 'login' ? { login: { result: 'Failed' } } : { query: { tokens: { logintoken: 'login-token' } } };
	const result = await run( [ '--all' ] );
	expect( result.code ).toBe( 1 );
	expect( result.output ).toContain( 'Login failed' );
	expect( edits() ).toHaveLength( 0 );
} );
