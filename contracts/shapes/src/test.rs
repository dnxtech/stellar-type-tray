use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, Map, Vec};

fn client(env: &Env) -> ShapesClient<'_> {
    ShapesClient::new(env, &env.register(Shapes, ()))
}

fn run(env: &Env, sheets: Vec<Sheet>) -> Run {
    Run {
        sheets,
        by_ink: Map::new(env),
        pair: (Ink::Black, Address::generate(env)),
        spare: None,
    }
}

#[test]
fn first_returns_a_sheet_or_an_error() {
    let env = Env::default();
    let client = client(&env);
    let one = run(&env, Vec::from_array(&env, [Sheet::Blank]));
    assert_eq!(client.first(&one), Sheet::Blank);
    assert_eq!(client.count(&one), 1);
    let none = run(&env, Vec::new(&env));
    assert_eq!(client.try_first(&none), Err(Ok(PressError::Empty)));
}

#[test]
fn group_and_split_keep_the_stamp() {
    let env = Env::default();
    let client = client(&env);
    let stamp = Stamp(Ink::Red, 3);
    assert_eq!(
        client.group(&stamp).get(Ink::Red),
        Some(Vec::from_array(&env, [stamp.clone()]))
    );
    assert_eq!(client.split(&stamp), (Ink::Red, Some(stamp)));
}

#[test]
fn recursive_records_are_accepted() {
    let env = Env::default();
    let client = client(&env);
    let fold = Fold {
        ink: Ink::Black,
        inner: Vec::new(&env),
    };
    let chase = Chase {
        formes: Vec::new(&env),
    };
    assert_eq!(client.depth(&fold), 0);
    assert_eq!(client.lock(&chase), 0);
    assert!(client.accept(&1u32.into()));
}
