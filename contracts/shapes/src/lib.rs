//! One contract whose public interface uses every kind of type a contract spec
//! can declare, so Type Tray can be checked against all of them on chain.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Address, Env, Map, Val, Vec,
};

/// Integer enum.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Ink {
    Black = 0,
    Red = 1,
}

/// Error enum.
#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PressError {
    Empty = 1,
    Jammed = 2,
}

/// Tuple struct.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Stamp(pub Ink, pub u32);

/// Union with and without data.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Sheet {
    Blank,
    Printed(Stamp),
    Mixed(Ink, Stamp),
}

/// Struct holding vectors, maps, tuples and options.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Run {
    pub sheets: Vec<Sheet>,
    pub by_ink: Map<Ink, Vec<Stamp>>,
    pub pair: (Ink, Address),
    pub spare: Option<Address>,
}

/// Direct recursion through a vector.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Fold {
    pub ink: Ink,
    pub inner: Vec<Fold>,
}

/// Half of a two-type cycle.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Chase {
    pub formes: Vec<Forme>,
}

/// The other half of the cycle.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Forme {
    pub nested: Map<u32, Chase>,
    pub ink: Ink,
}

#[contract]
pub struct Shapes;

#[contractimpl]
impl Shapes {
    /// Counts the sheets in a run.
    pub fn count(run: Run) -> u32 {
        run.sheets.len()
    }

    /// Returns the first sheet, or an error when there is none.
    pub fn first(run: Run) -> Result<Sheet, PressError> {
        run.sheets.get(0).ok_or(PressError::Empty)
    }

    /// Groups one stamp under its ink.
    pub fn group(env: Env, stamp: Stamp) -> Map<Ink, Vec<Stamp>> {
        let mut grouped = Map::new(&env);
        grouped.set(stamp.0, Vec::from_array(&env, [stamp]));
        grouped
    }

    /// Returns a tuple holding an ink and an optional stamp.
    pub fn split(stamp: Stamp) -> (Ink, Option<Stamp>) {
        (stamp.0, Some(stamp))
    }

    /// Takes a self-referring record.
    pub fn depth(fold: Fold) -> u32 {
        fold.inner.len()
    }

    /// Takes a record from a two-type cycle.
    pub fn lock(chase: Chase) -> u32 {
        chase.formes.len()
    }

    /// Takes an untyped value, which declares no named type.
    pub fn accept(_anything: Val) -> bool {
        true
    }
}

#[cfg(test)]
mod test;
