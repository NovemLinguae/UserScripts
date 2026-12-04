import { DraftCleanerTasks } from './DraftCleanerTasks.js';

export class DraftCleanerController {
	execute() {
		// don't run when not viewing articles
		const action = mw.config.get( 'wgAction' );
		const isNotViewing = action != 'view';
		if ( isNotViewing ) {
			return;
		}

		// don't run when viewing diffs
		const isDiff = mw.config.get( 'wgDiffNewId' );
		if ( isDiff ) {
			return;
		}

		// Don't run in virtual namespaces
		const isVirtualNamespace = mw.config.get( 'wgNamespaceNumber' ) < 0;
		if ( isVirtualNamespace ) {
			return;
		}

		let menuID = 'p-navigation';
		if ( window.draftCleanerPutInToolsMenu ) {
			menuID = 'p-tb';
		} else if ( window.draftCleanerPutInMoreMenu ) {
			menuID = 'p-cactions';
		}

		const titleWithNamespaceAndUnderscores = this.getArticleName();
		const namespaceNumber = mw.config.get( 'wgNamespaceNumber' );
		let running = false;

		// Add DraftCleaner to the toolbar
		mw.util.addPortletLink( menuID, '#', 'Run DraftCleaner', 'DraftCleanerLink' );

		$( '#DraftCleanerLink' ).on( 'click', async () => {
			// prevent running the script while script is already in progress
			if ( running ) {
				return;
			}
			running = true;
			await this.runDraftCleaner( titleWithNamespaceAndUnderscores, namespaceNumber );
		} );
	}

	async runDraftCleaner( titleWithNamespaceAndUnderscores, namespaceNumber ) {
		mw.notify( 'Parsing page content...' );

		// get page wikicode
		const titleWithNamespaceAndSpaces = titleWithNamespaceAndUnderscores.replace( /_/g, ' ' );
		const originalWikicode = await this.getWikicode( titleWithNamespaceAndUnderscores );
		let wikicode = originalWikicode;

		const tasks = new DraftCleanerTasks();
		wikicode = tasks.cleanDraft( wikicode, namespaceNumber, titleWithNamespaceAndSpaces );

		const needsChanges = wikicode != originalWikicode;
		if ( needsChanges ) {
			const summary = 'clean up ([[User:Novem Linguae/Scripts/DraftCleaner.js|DraftCleaner]])';
			await this.goToShowChangesScreen( titleWithNamespaceAndUnderscores, wikicode, summary );
		} else {
			mw.notify( 'No changes needed!' );
		}
	}

	async getWikicode( title ) {
		if ( !mw.config.get( 'wgCurRevisionId' ) ) {
			return '';
		} // if page is deleted, return blank
		const api = new mw.Api();
		const response = await api.get( {
			action: 'parse',
			page: title,
			prop: 'wikitext',
			formatversion: '2',
			format: 'json'
		} );
		return response.parse.wikitext;
	}

	goToShowChangesScreen( titleWithNamespaceAndUnderscores, wikicode, editSummary ) {
		const titleEncoded = encodeURIComponent( titleWithNamespaceAndUnderscores );
		const wgServer = mw.config.get( 'wgServer' );
		const wgScriptPath = mw.config.get( 'wgScriptPath' );
		const baseURL = wgServer + wgScriptPath + '/';
		// @copyright devside, CC BY-SA 4.0, https://stackoverflow.com/a/12464290/3480193
		$( `<form action="${ baseURL }index.php?title=${ titleEncoded }&action=submit" method="POST"/>` )
			.append( $( '<input type="hidden" name="wpTextbox1">' ).val( wikicode ) )
			.append( $( '<input type="hidden" name="wpSummary">' ).val( editSummary ) )
			.append( $( '<input type="hidden" name="mode">' ).val( 'preview' ) )
			.append( $( '<input type="hidden" name="wpDiff">' ).val( 'Show changes' ) )
			.append( $( '<input type="hidden" name="wpUltimateParam">' ).val( '1' ) )
			.appendTo( $( document.body ) ) // it has to be added somewhere into the <body>
			.trigger( 'submit' );
	}

	/** returns the pagename, including the namespace name, but with spaces replaced by underscores */
	getArticleName() {
		return mw.config.get( 'wgPageName' );
	}
}
