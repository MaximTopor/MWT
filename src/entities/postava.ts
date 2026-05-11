import { Person } from "./person";

export class Postava {
  constructor(
    public postava: string,
    public dolezitost: "hlavn\u00E1 postava" | "ved\u013Eaj\u0161ia postava",
    public herec: Person
  ){}
}
