// <nowiki>

// Move these to a bootstrap file?
const { ControllerUtils } = require( './modules/ControllerUtils.js' );
const { GANReviewController } = require( './modules/GANReviewController.js' );
const { GANReviewHTMLGenerator } = require( './modules/GANReviewHTMLGenerator.js' );
const { GANReviewWikicodeGenerator } = require( './modules/GANReviewWikicodeGenerator.js' );
const { GARCloserController } = require( './modules/GARCloserController.js' );
const { GARCloserHTMLGenerator } = require( './modules/GARCloserHTMLGenerator.js' );
const { GARCloserWikicodeGenerator } = require( './modules/GARCloserWikicodeGenerator.js' );
const { MassGARController } = require( './modules/MassGARController.js' );
const { MassGARHTMLGenerator } = require( './modules/MassGARHTMLGenerator.js' );
const { MassGARWikicodeGenerator } = require( './modules/MassGARWikicodeGenerator.js' );

$( async () => {
	await mw.loader.using( [ 'mediawiki.api', 'mediawiki.util' ] );
	const ganController = new GANReviewController();
	await ganController.execute(
		new GANReviewWikicodeGenerator(),
		new GANReviewHTMLGenerator(),
		new ControllerUtils()
	);

	const garController = new GARCloserController();
	await garController.execute(
		new GARCloserWikicodeGenerator(),
		new GARCloserHTMLGenerator(),
		new ControllerUtils()
	);

	const massGARController = new MassGARController();
	await massGARController.execute(
		new MassGARWikicodeGenerator(),
		new MassGARHTMLGenerator(),
		new GARCloserController(),
		new GARCloserWikicodeGenerator(),
		new ControllerUtils()
	);

	// TODO: extract API calls into a MediaWikiApi class, which is essentially the model. can be 1 class used by both GANReviewController and GARCloserController
	// TODO: extract $ and location into a Browser class, which is essentially the view. maybe also merge HTMLGenerators into this class
	// TODO: selenium tests
} );

// </nowiki>
