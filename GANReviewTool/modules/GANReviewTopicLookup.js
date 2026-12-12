/**
 * A Codex menu item. Topics have a description (the breadcrumb). Dividers have disabled: true.
 *
 * @typedef {Object} TopicMenuItem
 * @property {string} value
 * @property {string} label
 * @property {string} [description]
 * @property {boolean} [disabled]
 */

/**
 * A type-to-search replacement for the GANReviewTool-Topic <select>, using a Codex Lookup (https://doc.wikimedia.org/codex/latest/components/demos/lookup.html). The <select> stays in the DOM, hidden, and is kept in sync, so the rest of the code can keep reading the selected topic from it. If Codex fails to load, the <select> is left visible.
 */
export class GANReviewTopicLookup {
	/**
	 * @param {HTMLSelectElement} select
	 * @param {HTMLElement} mountPoint
	 */
	async mount( select, mountPoint ) {
		let req;
		try {
			req = await mw.loader.using( [ 'vue', '@wikimedia/codex' ] );
		} catch ( err ) {
			// Codex didn't load. Leave the plain <select> visible.
			return;
		}
		const Vue = req( 'vue' );
		const { CdxLookup } = req( '@wikimedia/codex' );

		const options = Array.from( select.options ).map( ( option, index ) => ( {
			index,
			text: option.text,
			disabled: option.disabled,
			topic: option.value
		} ) );
		const items = this.getMenuItems( options );
		const filterItems = ( query ) => this.filterMenuItems( items, query );

		const app = Vue.createMwApp( {
			data: () => ( {
				selected: null,
				inputValue: '',
				// start with the full list, so clicking into the empty box shows everything to browse
				menuItems: filterItems( '' )
			} ),
			methods: {
				onInput( value ) {
					this.inputValue = value;
					this.menuItems = filterItems( value );
				},
				onSelect( value ) {
					this.selected = value;
					// value is the option's index in the <select>. null means the user cleared or changed the text, so go back to the blank option, which makes the "You must select a topic" validation work.
					select.selectedIndex = value === null ? 0 : Number( value );
				}
			},
			render() {
				return Vue.h( CdxLookup, {
					selected: this.selected,
					'onUpdate:selected': this.onSelect,
					inputValue: this.inputValue,
					'onUpdate:inputValue': this.onInput,
					onInput: this.onInput,
					menuItems: this.menuItems,
					menuConfig: { visibleItemLimit: 10 },
					placeholder: 'Click to browse, or type to search, e.g. "rail stations" or "2010s films"'
				}, {
					'no-results': () => 'No matching topics'
				} );
			}
		} );
		app.mount( mountPoint );
		select.style.display = 'none';
	}

	/**
	 * Turn the <select>'s options into Codex menu items. Disabled level 2 headings (e.g. ==History==) are kept as disabled items, to act as dividers when browsing the full list. Other disabled headings are left out, but are used to build a breadcrumb in each item's description, so that e.g. "Politicians — Asia" shows "History › Historical figures › Politicians".
	 *
	 * @param {Array<{index: number, text: string, disabled: boolean, topic: string}>} options
	 * @return {TopicMenuItem[]}
	 */
	getMenuItems( options ) {
		const items = [];
		let breadcrumbs = []; // breadcrumbs[ level ] = heading text
		for ( const option of options ) {
			const match = option.text.match( /^(={2,})\s*(.+?)\s*=+$/ );
			if ( !match ) {
				continue; // the blank first option
			}
			const level = match[ 1 ].length;
			const label = match[ 2 ];
			breadcrumbs = breadcrumbs.slice( 0, level );
			breadcrumbs[ level ] = label;
			if ( option.disabled ) {
				if ( level === 2 ) {
					items.push( {
						value: `heading-${ option.index }`,
						label: label,
						disabled: true
					} );
				}
				continue;
			}
			const parents = breadcrumbs.slice( 3, level ).filter( Boolean );
			items.push( {
				value: String( option.index ),
				label: label,
				description: [ option.topic, ...parents ].join( ' › ' )
			} );
		}
		return items;
	}

	/**
	 * An empty query returns every item, including the disabled dividers, for browsing. Otherwise the dividers are left out, and every word in the query must appear in the label or the description. Items whose label contains the whole query are listed first.
	 *
	 * @param {TopicMenuItem[]} items
	 * @param {string} query
	 * @return {TopicMenuItem[]}
	 */
	filterMenuItems( items, query ) {
		query = query.trim().toLowerCase();
		if ( !query ) {
			return items;
		}
		const words = query.split( /\s+/ );
		const matches = items.filter( ( item ) => {
			if ( item.disabled ) {
				return false;
			}
			const haystack = `${ item.label } ${ item.description }`.toLowerCase();
			return words.every( ( word ) => haystack.includes( word ) );
		} );
		const labelMatches = matches.filter( ( item ) => item.label.toLowerCase().includes( query ) );
		const otherMatches = matches.filter( ( item ) => !item.label.toLowerCase().includes( query ) );
		return [ ...labelMatches, ...otherMatches ];
	}
}
