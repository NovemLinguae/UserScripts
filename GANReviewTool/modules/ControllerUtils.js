/**
 * @file Code that is shared between GANReviewController and GARCloserController. If both controllers need the same function, put it here instead of duplicating it.
 */

/**
 * Run a "read page, change wikicode, save page" step, and run the entire step again if somebody else saved the same page at the same moment. Reading the page again is important. It makes sure that the other person's edit is kept.
 *
 * @param {Function} step Async function that reads the page, changes its wikicode, and saves it
 * @param {number} [maxAttempts]
 * @return {Promise<*>} Whatever step returns
 */
export async function retryOnEditConflict( step, maxAttempts = 3 ) {
	for ( let attempt = 1; ; attempt++ ) {
		try {
			return await step();
		} catch ( err ) {
			if ( err !== 'editconflict' || attempt >= maxAttempts ) {
				throw err;
			}
		}
	}
}
