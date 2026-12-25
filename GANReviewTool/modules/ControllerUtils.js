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
	 * @return {string} Includes the namespace. Has spaces instead of underscores, which prevents some bugs later.
	 */
	getCurrentPageTitle() {
		return mw.config.get( 'wgPageName' ).replace( /_/g, ' ' );
	}

	/**
	 * @return {boolean} False if the user is editing, viewing history, viewing a diff, viewing a deleted page, etc.
	 */
	isViewingPage() {
		// don't run when not viewing articles
		const action = mw.config.get( 'wgAction' );
		if ( action !== 'view' ) {
			return false;
		}

		// don't run when viewing diffs
		const isDiff = mw.config.get( 'wgDiffNewId' );
		if ( isDiff ) {
			return false;
		}

		const isDeletedPage = ( !mw.config.get( 'wgCurRevisionId' ) );
		return !isDeletedPage;
	}

	/**
	 * Throws an error if the page doesn't exist
	 */
	async getWikicode( title ) {
		const api = new mw.Api();
		const params = {
			action: 'parse',
			page: title,
			prop: 'wikitext',
			format: 'json'
		};
		const result = await this.retryApiRequest( () => api.post( params ) );
		const wikicode = result.parse.wikitext[ '*' ];
		return wikicode;
	}

	/**
	 * @return {Promise<number|undefined>} The new revision ID. Undefined if it was a null edit (the page already had that exact wikicode).
	 */
	async makeEdit( title, editSummary, wikicode ) {
		const api = new mw.Api();
		const params = {
			action: 'edit',
			format: 'json',
			title: title,
			text: wikicode,
			summary: editSummary
		};
		let attempts = 0;
		const result = await this.retryApiRequest( () => {
			attempts++;
			return api.postWithToken( 'csrf', params );
		} );
		if ( result.edit.newrevid === undefined && attempts > 1 ) {
			// Null edit. An earlier attempt was saved, but its response got lost.
			return await this.getRevisionIDOfNewestRevision( title );
		}
		const revisionID = result.edit.newrevid;
		return revisionID;
	}

	/**
	 * Same as makeEdit(), but throws an error if it was a null edit
	 *
	 * @return {Promise<number>} The new revision ID
	 */
	async makeEditAndRequireChange( title, editSummary, wikicode ) {
		const revisionID = await this.makeEdit( title, editSummary, wikicode );
		if ( revisionID === undefined ) {
			throw new Error( 'Generated wikicode and page wikicode were identical, resulting in a null edit.' );
		}
		return revisionID;
	}

	/**
	 * Lets you append without getting the Wikicode first. Saves an API query.
	 */
	async appendToPage( title, editSummary, wikicodeToAppend ) {
		const api = new mw.Api();
		const params = {
			action: 'edit',
			format: 'json',
			title: title,
			appendtext: wikicodeToAppend,
			summary: editSummary
		};
		const result = await api.postWithToken( 'csrf', params );
		const revisionID = result.edit.newrevid;
		return revisionID;
	}

	async getRevisionIDOfNewestRevision( pageTitle ) {
		const api = new mw.Api();
		const params = {
			action: 'query',
			format: 'json',
			prop: 'revisions',
			titles: pageTitle,
			formatversion: '2',
			rvlimit: '1',
			rvdir: 'older'
		};
		const result = await this.retryApiRequest( () => api.post( params ) );
		if ( result.query.pages[ 0 ].missing ) {
			throw new Error( 'getRevisionIDOfNewestRevision: Page appears to have zero revisions' );
		}
		const revisionID = result.query.pages[ 0 ].revisions[ 0 ].revid;
		return revisionID;
	}

	/**
	 * @param {Array} listOfTitles
	 * @return {Promise<Object>} {'Page title': 'Page wikicode', 'Page title2': 'Page wikicode2'} Maximum 12MB of result wikicode. Will cut off after that.
	 */
	async getWikicodeForMultiplePages( listOfTitles ) {
		const api = new mw.Api();
		const params = {
			action: 'query',
			format: 'json',
			prop: 'revisions',
			titles: listOfTitles.join( '|' ),
			formatversion: '2',
			rvprop: 'content'
		};
		const result = await this.retryApiRequest( () => api.post( params ) );
		const simplified = this.simplifyQueryRevisionsObject( result );

		return simplified;
	}

	/**
	 * convert from the complex format returned by API action=query&prop=revisions, to
	 * {'Page title': 'Page wikicode', 'Page title2': 'Page wikicode2'}
	 */
	simplifyQueryRevisionsObject( queryRevisionsObject ) {
		const pages = queryRevisionsObject.query.pages;
		let newFormat = {};
		for ( const page of pages ) {
			if ( page.missing ) {
				continue;
			} // on testwiki, these pages may not be created yet. just skip em
			const key = page.title;
			const value = page.revisions[ 0 ].content;
			newFormat[ key ] = value;
		}
		newFormat = this.alphabetizeObjectByKeys( newFormat );
		return newFormat;
	}

	/**
	 * @copyright Mathias Bynens, CC BY-SA 4.0, https://stackoverflow.com/a/31102605/3480193
	 */
	alphabetizeObjectByKeys( unordered ) {
		return Object.keys( unordered ).sort().reduce(
			( obj, key ) => {
				obj[ key ] = unordered[ key ];
				return obj;
			},
			{}
		);
	}

	async hasATOP( title ) {
		const wikicode = await this.getWikicode( title );
		return Boolean( wikicode.match( /\{\{Atop/i ) );
		// TODO: don't match a small ATOP, must be ATOP of entire talk page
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
