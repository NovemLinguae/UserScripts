/**
 * A menu item. Topics have a description (the breadcrumb). Dividers have disabled: true.
 *
 * @typedef {Object} TopicMenuItem
 * @property {string} value
 * @property {string} label
 * @property {string} [description]
 * @property {boolean} [disabled]
 */

/**
 * A type-to-search replacement for the GANReviewTool-Topic <select>, using an OOUI ComboBoxInputWidget (https://doc.wikimedia.org/oojs-ui/master/js/OO.ui.ComboBoxInputWidget.html). The <select> stays in the DOM, hidden, and is kept in sync, so the rest of the code can keep reading the selected topic from it. If OOUI fails to load, the <select> is left visible.
 */
export class GANReviewTopicLookup {
	/**
	 * @param {HTMLSelectElement} select
	 * @param {HTMLElement} mountPoint
	 */
	async mount( select, mountPoint ) {
		try {
			await mw.loader.using( [ 'oojs-ui-core' ] );
		} catch ( err ) {
			// OOUI didn't load. Leave the plain <select> visible.
			return;
		}

		const options = Array.from( select.options ).map( ( option, index ) => ( {
			index,
			text: option.text,
			disabled: option.disabled,
			topic: option.value
		} ) );
		const items = this.getMenuItems( options );

		const comboBox = new OO.ui.ComboBoxInputWidget( {
			placeholder: 'Click to browse, or type to search, e.g. "rail stations" or "2010s films"',
			$overlay: true,
			menu: {
				// we do our own filtering, because OOUI's only looks for one continuous string
				filterFromInput: false,
				classes: [ 'GANReviewTool-TopicMenu' ]
			}
		} );
		const menu = comboBox.getMenu();
		let chosenItem = null;

		const showItems = ( itemsToShow ) => {
			menu.clearItems();
			menu.addItems( this.makeOptionWidgets( itemsToShow ) );
			menu.selectItem( chosenItem ? menu.findItemFromData( chosenItem.value ) : null );
		};

		// By default, OOUI writes the option's data into the text box, and selects the option whose data matches the text box. Neither works here, because several topics can have the same label, so the data has to be the option's index in the <select>.
		comboBox.onMenuChoose = ( optionWidget ) => {
			chosenItem = items.find( ( item ) => item.value === optionWidget.getData() );
			select.selectedIndex = Number( chosenItem.value );
			comboBox.setValue( chosenItem.label );
			// show the full list the next time the menu is opened
			showItems( items );
		};
		comboBox.onInputChange = ( value ) => {
			if ( chosenItem && value === chosenItem.label ) {
				return;
			}
			// The user cleared or changed the text, so go back to the blank option, which makes the "You must select a topic" validation work.
			chosenItem = null;
			select.selectedIndex = 0;
			showItems( this.filterMenuItems( items, value ) );
		};
		comboBox.onMenuItemsChange = () => {};
		// OOUI hides the dropdown button when the menu is empty, which it was when the combo box was created. From now on it always has at least one item.
		comboBox.$element.removeClass( 'oo-ui-comboBoxInputWidget-empty' );

		// start with the full list, so clicking into the empty box shows everything to browse
		showItems( items );
		mountPoint.append( comboBox.$element[ 0 ] );
		select.style.display = 'none';
	}

	/**
	 * @param {TopicMenuItem[]} items
	 * @return {Array} OO.ui.MenuOptionWidget and OO.ui.MenuSectionOptionWidget objects
	 */
	makeOptionWidgets( items ) {
		if ( !items.length ) {
			return [ new OO.ui.MenuOptionWidget( { label: 'No matching topics', disabled: true } ) ];
		}
		return items.map( ( item ) => {
			if ( item.disabled ) {
				return new OO.ui.MenuSectionOptionWidget( { label: item.label } );
			}
			return new OO.ui.MenuOptionWidget( {
				data: item.value,
				label: $( '<span>' ).append(
					$( '<span>' ).text( item.label ),
					$( '<span>' ).addClass( 'GANReviewTool-TopicDescription' ).text( item.description )
				)
			} );
		} );
	}

	/**
	 * Turn the <select>'s options into menu items. Disabled level 2 headings (e.g. ==History==) are kept as disabled items, to act as dividers when browsing the full list. Other disabled headings are left out, but are used to build a breadcrumb in each item's description, so that e.g. "Politicians — Asia" shows "History › Historical figures › Politicians".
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
