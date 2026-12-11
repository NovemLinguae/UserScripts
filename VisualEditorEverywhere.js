// <nowiki>

// TODO: fix the race condition. still present as of 04/19/24. got it when clicking from WT:NPPC to WP:NPPC. not consistently reproducible. use mw.hook( 've.activationComplete' )? list of VE hooks: https://codesearch.wmcloud.org/deployed/?q=mw%5C.hook.*%5C.fire&files=&excludeFiles=&repos=mediawiki%2Fextensions%2FVisualEditor.
// 04/25/24. got the race condition when visiting https://en.wikipedia.org/wiki/Wikipedia:New_pages_patrol/Backlog_drives/May_2024#Signing_up
// 12/11/26. AI thinks it might have fixed the race condition. The theory is .ve-not-available elements were added after the script runs, causing the VE section links to be hidden. If this bug isn't seen for a long time, we can consider it fixed and delete these comments.

// TODO: add support for [edit] links in diffs

class VisualEditorEverywhere {
	execute() {
		// VE only edits wikitext. This also skips .js, .css, .json, Scribunto modules, etc.
		if ( mw.config.get( 'wgPageContentModel' ) !== 'wikitext' ) {
			return;
		}

		const veTabIsPresent = $( '#ca-ve-edit' ).length;
		if ( !veTabIsPresent ) {
			this.insertVETab();
		}

		// we also need to check section links, not just the tab. if you save a VE edit, the VETab will already be present, but the VESectionLinks will not be present and need to be added back. insertVESectionLink() checks each section individually, so calling it again is safe.
		this.insertVESectionLink();
	}

	/** Insert Edit tab at top of page */
	insertVETab() {
		const veEditUrl = mw.html.escape( mw.util.getUrl( mw.config.get( 'wgPageName' ), { veaction: 'edit' } ) );
		const skin = mw.config.get( 'skin' );
		let htmlToInsert;
		switch ( skin ) {
			case 'timeless':
				htmlToInsert =
`<li id="ca-ve-edit" class="mw-list-item" style="display: inline-block">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">
		<span>VEdit</span>
	</a>
</li>`;
				break;
			case 'vector-2022':
				htmlToInsert =
`<li id="ca-ve-edit" class="vector-tab-noicon mw-list-item">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
			case 'modern':
				htmlToInsert =
`<li id="ca-ve-edit" class="collapsible" style="display: block;">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
			case 'minerva':
				htmlToInsert =
`<a id="ca-ve-edit" href="${ veEditUrl }" class="edit-page menu__item--page-actions-edit userlink" data-mw="interface" data-event-name="menu.edit" role="button" title="Edit this page [alt-shift-v]">VEdit</a>`;
				break;
			case 'vector':
			case 'monobook':
			default:
				htmlToInsert =
`<li id="ca-ve-edit" class="collapsible">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
		}

		$( '#ca-edit' ).before( htmlToInsert );
		$( '#ca-ve-edit' ).show();
	}

	/**
	 * Insert [ vedit ] by each section
	 *
	 * We use our own class (visualeditoreverywhere-editsection) instead of mw-editsection-visualeditor. On pages where VE is not available, MediaWiki adds .ve-not-available to the page, and VisualEditor's CSS then hides .mw-editsection-visualeditor and adds an extra "[" before the link after it. Our own class avoids both. Modern MediaWiki CSS hides .mw-editsection-bracket and .mw-editsection-divider and draws the brackets and pipes with ::before and ::after, so the divider we insert is only seen on wikis with older CSS.
	 */
	insertVESectionLink() {
		const skin = mw.config.get( 'skin' );

		$( '.mw-editsection' ).each( function () {
			const $editSection = $( this );

			// TODO: possible cause of the race condition at the top of this file. VisualEditor may render its own .mw-editsection-visualeditor links on the server, then hide them with .ve-not-available if it turns out VE isn't available. If so, this check finds those hidden links and skips the section, and the user sees no vedit link at all. A possible fix is to ignore .mw-editsection-visualeditor when <html> has the ve-not-available class. Needs testing on-wiki before patching.
			if ( $editSection.find( '.mw-editsection-visualeditor, .visualeditoreverywhere-editsection' ).length ) {
				return;
			}

			// Generate visual editor section link from the source edit link
			const $sourceEditLink = $editSection.find( 'a' ).first();
			const sourceEditHref = $sourceEditLink.attr( 'href' );
			if ( !sourceEditHref ) {
				return;
			}
			const url = new URL( sourceEditHref, location.href );
			// For users with the 2017 wikitext editor, VisualEditor's setupEditLinks() rewrites action=edit to veaction=editsource. Depending on load order, that may have already happened.
			const isSourceEditLink = url.searchParams.get( 'action' ) === 'edit' || url.searchParams.get( 'veaction' ) === 'editsource';
			if ( !isSourceEditLink ) {
				return;
			}
			url.searchParams.delete( 'action' );
			url.searchParams.set( 'veaction', 'edit' );

			const $veEditLink = $( '<a>' )
				.addClass( 'visualeditoreverywhere-editsection' )
				.attr( 'href', url.toString() )
				.text( 'vedit' );

			switch ( skin ) {
				case 'minerva':
					$veEditLink.attr( 'style', 'padding-left:1em; font-size:0.6em; font-family:sans-serif;' );
					$editSection.prepend( $veEditLink );
					break;
				default: {
					// No whitespace outside the divider. Modern CSS hides the divider and adds " | " in an inline-block ::after, which doesn't collapse with the whitespace that follows it, so any whitespace here would render as a double space. The spaces inside the divider are for wikis with older CSS, which still show it.
					const $divider = $( '<span>' )
						.addClass( 'mw-editsection-divider' )
						.text( ' | ' );
					$sourceEditLink.before( $veEditLink, $divider );
					break;
				}
			}
		} );
	}
}

mw.loader.using( 'mediawiki.util' ).then( () => {
	// Fires on page load, and again whenever page content is replaced (VE save, DiscussionTools reply, etc.). execute() is safe to call more than once.
	mw.hook( 'wikipage.content' ).add( () => {
		( new VisualEditorEverywhere() ).execute();
	} );

	// Backup for when VE closes without replacing the page content, for example when the user cancels an edit
	mw.hook( 've.deactivationComplete' ).add( () => {
		( new VisualEditorEverywhere() ).execute();
	} );
} );

// </nowiki>
