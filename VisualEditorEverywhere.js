// <nowiki>

// TODO: add support for [edit] links in diffs

class VisualEditorEverywhere {
	execute() {
		// VE only edits wikitext. This also skips .js, .css, .json, Scribunto modules, etc.
		if ( mw.config.get( 'wgPageContentModel' ) !== 'wikitext' ) {
			return;
		}

		// VisualEditor renders its own tab and section links on the server, then hides them with CSS if <html> has the ve-not-available class. Hidden links don't count as present.
		this.veIsNotAvailable = $( 'html' ).hasClass( 've-not-available' );

		const veTabIsPresent = $( '#ca-visualeditoreverywhere-edit' ).length || ( $( '#ca-ve-edit' ).length && !this.veIsNotAvailable );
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
`<li id="ca-visualeditoreverywhere-edit" class="mw-list-item" style="display: inline-block">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">
		<span>VEdit</span>
	</a>
</li>`;
				break;
			case 'vector-2022':
				htmlToInsert =
`<li id="ca-visualeditoreverywhere-edit" class="vector-tab-noicon mw-list-item">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
			case 'modern':
				htmlToInsert =
`<li id="ca-visualeditoreverywhere-edit" class="collapsible" style="display: block;">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
			case 'minerva':
				htmlToInsert =
`<a id="ca-visualeditoreverywhere-edit" href="${ veEditUrl }" class="edit-page menu__item--page-actions-edit userlink" data-mw="interface" data-event-name="menu.edit" role="button" title="Edit this page [alt-shift-v]">VEdit</a>`;
				break;
			case 'vector':
			case 'monobook':
			default:
				htmlToInsert =
`<li id="ca-visualeditoreverywhere-edit" class="collapsible">
	<a href="${ veEditUrl }" title="Edit this page [alt-shift-v]" accesskey="v">VEdit</a>
</li>`;
				break;
		}

		// Our own id, so VisualEditor's CSS for .ve-not-available #ca-ve-edit doesn't hide it, and so we don't duplicate the id of VisualEditor's own hidden tab
		$( '#ca-edit' ).before( htmlToInsert );
	}

	/**
	 * Insert [ vedit ] by each section
	 *
	 * We use our own class (visualeditoreverywhere-editsection) instead of mw-editsection-visualeditor. On pages where VE is not available, MediaWiki adds .ve-not-available to the page, and VisualEditor's CSS then hides .mw-editsection-visualeditor and adds an extra "[" before the link after it. Our own class avoids both. Modern MediaWiki CSS hides .mw-editsection-bracket and .mw-editsection-divider and draws the brackets and pipes with ::before and ::after, so the divider we insert is only seen on wikis with older CSS.
	 */
	insertVESectionLink() {
		const skin = mw.config.get( 'skin' );
		// VisualEditor's own section links are hidden when VE is not available, so they don't count
		const existingLinkSelector = this.veIsNotAvailable ?
			'.visualeditoreverywhere-editsection' :
			'.mw-editsection-visualeditor, .visualeditoreverywhere-editsection';

		$( '.mw-editsection' ).each( function () {
			const $editSection = $( this );

			if ( $editSection.find( existingLinkSelector ).length ) {
				return;
			}

			// Generate visual editor section link from the source edit link. Skip VisualEditor's own (possibly hidden) link.
			const $firstLink = $editSection.find( 'a' ).first();
			const $sourceEditLink = $editSection.find( 'a:not( .mw-editsection-visualeditor )' ).first();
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
					// Insert before the first link, which is VisualEditor's hidden link if there is one, so our link gets the "[" that modern CSS puts before the first link
					$firstLink.before( $veEditLink, $divider );
					break;
				}
			}
		} );
	}
}

( function () {
	// If the page is loading VisualEditor's init module, wait for it, so that the ve-not-available class is already on <html> when we check for it. Don't load it if the page isn't loading it.
	const veInitModule = 'ext.visualEditor.desktopArticleTarget.init';
	const veInitState = mw.loader.getState( veInitModule );
	const dependencies = [ 'mediawiki.util' ];
	if ( veInitState && veInitState !== 'registered' ) {
		dependencies.push( veInitModule );
	}

	function start() {
		// Fires on page load, and again whenever page content is replaced (VE save, DiscussionTools reply, etc.). execute() is safe to call more than once.
		mw.hook( 'wikipage.content' ).add( () => {
			( new VisualEditorEverywhere() ).execute();
		} );

		// Backup for when VE closes without replacing the page content, for example when the user cancels an edit
		mw.hook( 've.deactivationComplete' ).add( () => {
			( new VisualEditorEverywhere() ).execute();
		} );
	}

	// Start even if VisualEditor's init module fails to load. mw.util is always available on wikis, so in practice only the VE module can fail.
	mw.loader.using( dependencies ).then( start, start );
}() );

// </nowiki>
