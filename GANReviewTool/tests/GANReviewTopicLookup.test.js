const { GANReviewTopicLookup } = require( '../modules/GANReviewTopicLookup.js' );

let lookup;
beforeEach( () => {
	lookup = new GANReviewTopicLookup();
} );

const options = [
	{ index: 0, text: '', disabled: false, topic: '' },
	{ index: 1, text: '==History==', disabled: true, topic: 'History' },
	{ index: 2, text: '===Historical figures===', disabled: true, topic: 'History' },
	{ index: 3, text: '====Politicians====', disabled: true, topic: 'History' },
	{ index: 4, text: '======Politicians — Asia======', disabled: false, topic: 'History' },
	{ index: 5, text: '===World history===', disabled: true, topic: 'History' },
	{ index: 6, text: '====African history====', disabled: false, topic: 'History' },
	{ index: 7, text: '==Social sciences and society==', disabled: true, topic: 'Social sciences and society' },
	{ index: 8, text: '===Politics and government===', disabled: true, topic: 'Social sciences and society' },
	{ index: 9, text: '====Political figures====', disabled: false, topic: 'Social sciences and society' }
];

describe( 'getMenuItems(options)', () => {
	it( 'Should keep level 2 headings as disabled dividers, skip other disabled headings and the blank option, and build breadcrumbs', () => {
		const output = [
			{ value: 'heading-1', label: 'History', disabled: true },
			{ value: '4', label: 'Politicians — Asia', description: 'History › Historical figures › Politicians' },
			{ value: '6', label: 'African history', description: 'History › World history' },
			{ value: 'heading-7', label: 'Social sciences and society', disabled: true },
			{ value: '9', label: 'Political figures', description: 'Social sciences and society › Politics and government' }
		];
		expect( lookup.getMenuItems( options ) ).toEqual( output );
	} );
} );

describe( 'filterMenuItems(items, query)', () => {
	const items = [
		{ value: 'heading-0', label: 'History', disabled: true },
		{ value: '1', label: 'Politicians — Asia', description: 'History › Historical figures › Politicians' },
		{ value: '2', label: 'Asian history', description: 'History › World history' },
		{ value: '3', label: 'Rail stations — United States', description: 'Engineering and technology › Transport › Rail transport' }
	];

	it( 'Should return everything, including dividers, for an empty query', () => {
		expect( lookup.filterMenuItems( items, '  ' ) ).toEqual( items );
	} );

	it( 'Should leave out dividers when searching, even if they match', () => {
		expect( lookup.filterMenuItems( items, 'history' ) ).not.toContainEqual( items[ 0 ] );
	} );

	it( 'Should be case insensitive', () => {
		expect( lookup.filterMenuItems( items, 'RAIL' ) ).toEqual( [ items[ 3 ] ] );
	} );

	it( 'Should require every word to match, in any order, in the label or description', () => {
		expect( lookup.filterMenuItems( items, 'stations transport' ) ).toEqual( [ items[ 3 ] ] );
		expect( lookup.filterMenuItems( items, 'figures asia' ) ).toEqual( [ items[ 1 ] ] );
	} );

	it( 'Should list label matches first', () => {
		expect( lookup.filterMenuItems( items, 'history' ) ).toEqual( [ items[ 2 ], items[ 1 ] ] );
	} );
} );
