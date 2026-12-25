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
	const ganController = new GANReviewController();
	await ganController.execute(
		new GANReviewWikicodeGenerator( new WikicodeUtils() ),
		new GANReviewHTMLGenerator(),
		new ControllerUtils()
	);

	const garController = new GARCloserController();
	await garController.execute(
		new GARCloserWikicodeGenerator( new WikicodeUtils() ),
		new GARCloserHTMLGenerator(),
		new ControllerUtils()
	);

	// TODO: extract API calls into a MediaWikiApi class, which is essentially the model. can be 1 class used by both GANReviewController and GARCloserController
	// TODO: extract $ and location into a Browser class, which is essentially the view. maybe also merge HTMLGenerators into this class
	// TODO: selenium tests
} );

// </nowiki>
