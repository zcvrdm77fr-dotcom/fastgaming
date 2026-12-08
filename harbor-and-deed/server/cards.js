export const decks = {
  event: [
    { title: 'Visit from the President', text: 'Advance to Presidentin kesäasunto.', move: 32 },
    { title: 'Moominworld Ticket Sale', text: 'Collect €120 from advance ticket sales.', cash: 120 },
    { title: 'Summer Regatta', text: 'Collect €75 for a winning entry.', cash: 75 },
    { title: 'A Wrong Turn in Old Town', text: 'Go directly to Vanhakaupunki Lockup.', jail: true },
    { title: 'Steamship Departure', text: 'Advance to Höyrylaiva s/s Ukkopekka.', move: 14 },
    { title: 'Wind off the Archipelago', text: 'Move back three spaces.', back: 3 },
    { title: 'Harbor Repairs', text: 'Pay €25 per house and €100 per hotel.', repairs: true },
    { title: 'Opening Day', text: 'Advance to START and collect €200.', move: 0 },
  ],
  post: [
    { title: 'Old Town Market Stall', text: 'Collect €100 from the weekend market.', cash: 100 },
    { title: 'Garden Society Grant', text: 'Collect €60 for your garden restoration.', cash: 60 },
    { title: 'Bicycle Service', text: 'Pay a €40 repair bill.', cash: -40 },
    { title: 'Archipelago Ferry Pass', text: 'Pay €50 for a season pass.', cash: -50 },
    { title: 'Kultaranta Garden Tour', text: 'Advance to Kultarannan puutarha.', move: 25 },
    { title: 'Returned Deposit', text: 'Collect a €90 deposit refund.', cash: 90 },
    { title: 'Spare Key', text: 'Keep this card and use it to leave Lockup.', pardon: true },
    { title: 'Winter Storm Fund', text: 'Pay €65 toward harbor cleanup.', cash: -65 },
  ],
};
