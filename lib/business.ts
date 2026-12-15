// Who runs SuperYou: the same details as in Google Merchant Center (Business info), so Google
// and shoppers see one identity everywhere: About page, Contact page, footer and structured data.
export const BUSINESS = {
  legalName: "SuperYou SARL",
  street: "Samaha Bldg, 2nd floor, Moteur Street",
  locality: "Fanar",
  region: "Metn",
  postalCode: "901126",
  country: "LB",
  countryName: "Lebanon",
  previousDomain: "shopsuperyou.com",
} as const;
export const BUSINESS_ADDRESS = `${BUSINESS.street}, ${BUSINESS.locality}, ${BUSINESS.region} ${BUSINESS.postalCode}, ${BUSINESS.countryName}`;
