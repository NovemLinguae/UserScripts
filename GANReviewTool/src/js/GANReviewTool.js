// <nowiki>

// Move these to a bootstrap file?
const { ControllerUtils } = require( './ControllerUtils.js' );
const { GANReviewController } = require( './GANReviewController.js' );
const { GANReviewHTMLGenerator } = require( './GANReviewHTMLGenerator.js' );
const { GANReviewWikicodeGenerator } = require( './GANReviewWikicodeGenerator.js' );
const { GARCloserController } = require( './GARCloserController.js' );
const { GARCloserHTMLGenerator } = require( './GARCloserHTMLGenerator.js' );
const { GARCloserWikicodeGenerator } = require( './GARCloserWikicodeGenerator.js' );
const { WikicodeUtils } = require( './WikicodeUtils.js' );

$( async () => {
	await mw.loader.using( [ 'mediawiki.api', 'mediawiki.util' ] );
	const ganController = new GANReviewController(
		new GANReviewWikicodeGenerator( new WikicodeUtils() ),
		new GANReviewHTMLGenerator(),
		new ControllerUtils()
	);
	await ganController.execute();

	const garController = new GARCloserController(
		new GARCloserWikicodeGenerator( new WikicodeUtils() ),
		new GARCloserHTMLGenerator(),
		new ControllerUtils()
	);
	await garController.execute();
} );

// </nowiki>
