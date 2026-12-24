// Lets Jest import .html and .css files as strings, the same as esbuild's "text" loader does in `npm run build`.
module.exports = {
	process( fileContents ) {
		return { code: `module.exports = ${ JSON.stringify( fileContents ) };` };
	}
};
