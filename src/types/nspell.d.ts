declare module "nspell" {
  type SpellChecker = {
    correct(word: string): boolean;
  };

  function nspell(dictionary: unknown): SpellChecker;

  export default nspell;
}