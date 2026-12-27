export const supplier = `SKU,Qty,Unit,Price,Location,Currency
BR-01,10,cases,60,East,USD
BL-10,5,cases,54,East,USD
17,8,pcs,3,East,USD
GN-03,24,pcs,2,,USD`;
export const warehouse = `SKU,Qty,Unit,Old Unit Price,Location,Currency
BR-01,120,pcs,5,East,USD
BL-10,50,pcs,5,East,USD
17,8,pcs,3,East,USD
0017,8,pcs,3,West,USD
GN-03,18,pcs,2,East,USD
GN-03,6,pcs,2,West,USD`;
export const rules = [
  { sku: "BR-01", pack: "12", old: "" },
  { sku: "BL-10", pack: "10", old: "" },
];
export const quotes = `Supplier,SKU,Pack Size,Price,MOQ,Currency
Supplier A,BR-01,12,60,10,USD
Supplier B,BR-01,20,108,5,USD`;
export const dirty = `货号,数量,单位,单价,仓库,币种
D,2,件,4,东,USD
D,2,件,4,东,USD
P,3,箱,60,东,USD
Q,8,件,4,东,USD
C,1,件,4,东,CNY`;
export const stock = `编码,数量,单位,原单价,库位,币种
D,2,件,4,东,USD
P,36,件,5,东,USD
Q,9,件,4,东,USD
C,1,件,4,东,USD`;
