/**
 * Code that is shared between GANReviewController and GARCloserController. If both controllers need the same function, put it here instead of duplicating it.
 */
export class ControllerUtils {
	/**
	 * Run a "read page, change wikicode, save page" step, and run the entire step again if somebody else saved the same page at the same moment. Reading the page again is important. It makes sure that the other person's edit is kept.
	 *
	 * @param {Function} step Async function that reads the page, changes its wikicode, and saves it
	 * @param {number} [maxAttempts]
	 * @return {Promise<*>} Whatever step returns
	 */
	async retryOnEditConflict( step, maxAttempts = 3 ) {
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

	/**
	 * Run an API request, and try again a few times if there's a temporary network or server problem. The main one is the `http` error, which is the error code mw.Api gives when it doesn't get a usable response: a timeout, a dropped connection, or a server error. Database errors (`internal_api_error_DBQueryError`, etc.) are also retried.
	 *
	 * Only use this for requests that are safe to repeat: reading, or replacing the entire text of a page. Don't use it for appending, because sometimes the edit was saved and only the response got lost.
	 *
	 * @param {Function} sendRequest Sends the request, and returns the promise from mw.Api. Called once per attempt.
	 * @param {number[]} [delaysInSeconds] How long to wait before each retry
	 * @return {Promise<Object>} The API response. Rejects with an Error if it still fails with "http", or with the API error code (a string, same as mw.Api) for all other errors.
	 */
	async retryApiRequest( sendRequest, delaysInSeconds = [ 2, 5, 10 ] ) {
		for ( let attempt = 0; ; attempt++ ) {
			let code, details;
			try {
				// mw.Api rejects with two arguments. `await` only gives us the first one, so use .then() to get both.
				return await new Promise( ( resolve, reject ) => {
					sendRequest().then( resolve, ( ...args ) => {
						[ code, details ] = args;
						reject( code );
					} );
				} );
			} catch ( err ) {
				if ( this.isTemporaryError( code, details ) && attempt < delaysInSeconds.length ) {
					await new Promise( ( resolve ) => {
						setTimeout( resolve, delaysInSeconds[ attempt ] * 1000 );
					} );
					continue;
				}
				if ( code === 'http' ) {
					throw new Error( this.getHttpErrorMessage( details, attempt + 1 ) );
				}
				throw err;
			}
		}
	}

	/**
	 * Add a line to a status message area. The text is escaped, because it can contain wikitext or page titles. For example, some parser errors quote part of the page.
	 *
	 * @param {jQuery} $statusArea
	 * @param {string} text Plain text, not HTML
	 * @param {string} [cssClass]
	 */
	appendStatus( $statusArea, text, cssClass = '' ) {
		$statusArea.append( '<br>', $( '<span>' ).addClass( cssClass ).text( text ) );
	}

	/**
	 * @private
	 */
	isTemporaryError( code, details ) {
		if ( code === 'http' ) {
			// "abort" means it was canceled on purpose
			return !( details && details.textStatus === 'abort' );
		}
		return /^internal_api_error_DB/.test( code );
	}

	/**
	 * "http" by itself doesn't help with debugging. Say whether it was a timeout, a dropped connection (status 0), a server error (status 5xx), etc.
	 *
	 * @private
	 */
	getHttpErrorMessage( details, numberOfAttempts ) {
		const textStatus = details && details.textStatus;
		const httpStatus = details && details.xhr && details.xhr.status;
		return `http (textStatus: ${ textStatus }, HTTP status code: ${ httpStatus }, attempts: ${ numberOfAttempts })`;
	}
}
