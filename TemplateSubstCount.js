// <nowiki>

/*
When the user visits a template page, does an API search query to see how many times this template has been subst'd on user pages, then displays the count to the user.

Use case: Seeing how popular a template is before adding it to Twinkle.
*/

class TemplateSubstCount {
	constructor( mw, $ ) {
		this.mw = mw;
		// eslint-disable-next-line no-jquery/variable-pattern
		this.$ = $;
	}

	async execute() {
		if ( !this.isTemplatePage() ) {
			return;
		}

		const templateName = this.getTemplateName();
		try {
			if ( !( await this.hasTemplateMarker( templateName ) ) ) {
				return;
			}

			const count = await this.getSubstitutionCount( templateName );
			this.displayCount( count, templateName );
		} catch {
			this.mw.notify( 'Could not determine how many times this template was substituted.', {
				type: 'error'
			} );
		}
	}

	isTemplatePage() {
		return this.mw.config.get( 'wgNamespaceNumber' ) === 10;
	}

	getTemplateName() {
		return this.mw.config.get( 'wgTitle' );
	}

	async hasTemplateMarker( templateName ) {
		const api = new this.mw.Api();
		const response = await api.get( {
			action: 'query',
			format: 'json',
			formatversion: '2',
			prop: 'revisions',
			rvprop: 'content',
			rvslots: 'main',
			titles: `Template:${ templateName }`
		} );
		const page = response.query.pages[ 0 ];
		const revision = page && page.revisions && page.revisions[ 0 ];
		const mainSlot = revision && revision.slots && revision.slots.main;
		const wikitext = mainSlot && mainSlot.content;
		return typeof wikitext === 'string' &&
			wikitext.toLowerCase().includes( `<!-- Template:${ templateName } -->`.toLowerCase() );
	}

	escapeRegex( text ) {
		return text.replace( /[.*+?^${}()|[\]\\/"#@&<>~-]/g, '\\$&' );
	}

	buildInsourceSearch( templateName ) {
		return `insource:/\\<!-- Template:${ this.escapeRegex( templateName ) } --\\>/i`;
	}

	async getSubstitutionCount( templateName ) {
		const api = new this.mw.Api();
		const response = await api.get( {
			action: 'query',
			format: 'json',
			formatversion: '2',
			list: 'search',
			srsearch: this.buildInsourceSearch( templateName ),
			srnamespace: '3',
			srlimit: '0'
		} );

		return response.query.searchinfo.totalhits;
	}

	buildSearchUrl( templateName ) {
		const search = this.buildInsourceSearch( templateName );
		return `/w/index.php?search=${ encodeURIComponent( search ) }&title=Special%3ASearch&profile=advanced&fulltext=1&ns3=1&limit=1000`;
	}

	displayCount( count, templateName ) {
		const formattedCount = new Intl.NumberFormat( 'en-US' ).format( count );
		const countText = count === 1 ? '1 time' : `${ formattedCount } times`;
		const searchUrl = this.buildSearchUrl( templateName );
		const html = `This template has been subst'd on user talk pages <b>${ countText }</b>. <a href="${ searchUrl }">See pages.</a>`;
		this.$( '#contentSub' ).before( `<div class="TemplateSubstCount" style="background-color: lightgray; margin-bottom: 5px;">${ html }</div>` );
	}
}

$( async () => {
	await mw.loader.using( [ 'mediawiki.api' ], async () => {
		await ( new TemplateSubstCount( mw, $ ) ).execute();
	} );
} );

// </nowiki>
